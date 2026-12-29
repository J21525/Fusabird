import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SharedVideoContext } from './SharedVideoContext.js';
import { usePlayback } from '../hooks/usePlayback.js';
import { useSettings } from '../hooks/useSettings.js';
import { useVideoSync } from '../hooks/useVideoSync.js';
import { updateVideos } from '../services/adminService.js';
import { refreshVideoIndex } from '../services/musicVideoService.js';
import { getVideoTiming } from '../services/videoSyncStore.js';
import { isSlowConnection } from '../utils/connection.js';

const STALLS_BEFORE_SUSPEND = 3;
const STALL_WINDOW_MS = 30_000;
const ADJUST_SAVE_DELAY_MS = 600;
const DEFAULT_STATE = { errorCode: null, suspended: false, userAllowed: false };

const createVideoElement = () => {
  const element = document.createElement('video');
  element.muted = true;
  element.playsInline = true;
  element.preload = 'auto';
  element.disablePictureInPicture = true;
  element.disableRemotePlayback = true;
  element.className = 'shared-video';
  element.setAttribute('aria-label', 'Music video (muted)');
  return element;
};

// Which file to download. When there is a lite version ("Title.lite.mp4"), the mini player and left column use it
// and the large video view gets the original. 'saver' always uses the lite file; 'original' never does.
const pickUrl = (video, variant, quality) => {
  if (!video.liteUrl || quality === 'original') return video.url;
  if (quality === 'saver') return video.liteUrl;
  return variant === 'full' ? video.url : video.liteUrl;
};

// One <video> element for the whole app. The slots (VideoSlot) in the large screen, video view and mini player only
// provide a container: the element is moved between them without reloading, so the video is downloaded once and view
// changes are instant. Audio sync and connection handling also live here.
function SharedVideoProvider({ children }) {
  const { settings } = useSettings();
  const { getAudioElement } = usePlayback();
  const [element] = useState(createVideoElement);
  const videoRef = useRef(element);
  const keyRef = useRef(null);
  const stallsRef = useRef([]);
  const [slots, setSlots] = useState([]);
  const [states, setStates] = useState({});
  const [adjusts, setAdjusts] = useState({});
  const [adjustError, setAdjustError] = useState('');
  const adjustTimerRef = useRef(null);
  const [holding, setHolding] = useState(false);

  const active = slots.length > 0 ? slots[slots.length - 1] : null; // the most recently mounted slot wins
  const video = active?.video ?? null;
  const state = video ? (states[video.key] ?? DEFAULT_STATE) : DEFAULT_STATE;

  const patchState = useCallback((key, patch) => {
    setStates((current) => ({ ...current, [key]: { ...(current[key] ?? DEFAULT_STATE), ...patch } }));
  }, []);

  // Loading follows the current settings; the "Load video" button only authorizes this video
  const autoAllowed = settings.videoLoadMode === 'always' || (settings.videoLoadMode === 'auto' && !isSlowConnection());
  const enabled = Boolean(video) && (autoAllowed || state.userAllowed) && !state.suspended && state.errorCode === null;
  const url = video ? pickUrl(video, active.variant, settings.videoQuality) : null;
  // The thumbnail is shown until the first frame arrives
  const poster = video?.thumbnail ?? active?.poster ?? '';

  /* Keep the element inside the active slot's container */
  const container = active?.container ?? null;
  useLayoutEffect(() => {
    if (container) {
      if (element.parentNode !== container) container.appendChild(element);
    } else if (element.parentNode) {
      element.parentNode.removeChild(element);
    }
  }, [container, element]);

  /* Source: only downloaded while a slot is active and loading is allowed */
  useEffect(() => {
    if (!enabled) {
      if (element.getAttribute('src')) {
        element.pause();
        element.removeAttribute('src');
        element.load();
      }
      return;
    }
    if (element.getAttribute('src') !== url) {
      element.poster = poster;
      element.src = url;
    }
  }, [enabled, url, poster, element]);

  /* Errors and stalls */
  useEffect(() => {
    keyRef.current = video?.key ?? null;
    stallsRef.current = [];
  }, [video?.key]);

  useEffect(() => {
    const handleError = () => {
      if (keyRef.current && element.getAttribute('src')) patchState(keyRef.current, { errorCode: element.error?.code ?? 4 });
    };
    const handleWaiting = () => {
      if (!keyRef.current) return;
      const now = Date.now();
      stallsRef.current = [...stallsRef.current.filter((time) => now - time < STALL_WINDOW_MS), now];
      if (stallsRef.current.length >= STALLS_BEFORE_SUSPEND) {
        stallsRef.current = [];
        patchState(keyRef.current, { suspended: true });
      }
    };
    element.addEventListener('error', handleError);
    element.addEventListener('waiting', handleWaiting);
    return () => {
      element.removeEventListener('error', handleError);
      element.removeEventListener('waiting', handleWaiting);
    };
  }, [element, patchState]);

  /* Audio sync (runs once, wherever the video is shown) */
  const timing = video ? getVideoTiming(video) : { offset: 0, rate: 1 };
  const adjust = video ? (adjusts[video.key] ?? video.adjust) : 0;
  useVideoSync(videoRef, {
    enabled,
    getAudio: getAudioElement,
    offset: timing.offset + adjust,
    rate: timing.rate,
    loop: Boolean(video?.loop),
    audioWaitsVideo: settings.audioWaitsVideo,
    videoWaitsAudio: settings.videoWaitsAudio,
    onHoldChange: setHolding,
  });

  const register = useCallback((slot) => {
    setSlots((list) => [...list.filter((item) => item.id !== slot.id), slot]);
  }, []);
  const unregister = useCallback((id) => setSlots((list) => list.filter((item) => item.id !== id)), []);

  const retry = useCallback(() => {
    stallsRef.current = [];
    if (keyRef.current) patchState(keyRef.current, { errorCode: null, suspended: false, userAllowed: true });
  }, [patchState]);

  // Manual adjustment, for administrators. It is applied at once and saved for everyone when they stop pressing.
  const getAdjust = (item) => adjusts[item.key] ?? item.adjust;
  const setAdjust = useCallback((key, seconds) => {
    setAdjusts((current) => ({ ...current, [key]: seconds }));
    setAdjustError('');
    clearTimeout(adjustTimerRef.current);
    adjustTimerRef.current = setTimeout(() => {
      updateVideos({ items: [{ path: key, adjust: seconds }] })
        .then(refreshVideoIndex)
        .catch((error) => setAdjustError(error.message));
    }, ADJUST_SAVE_DELAY_MS);
  }, []);

  const value = {
    register,
    unregister,
    activeId: active?.id ?? null,
    enabled,
    holding: holding && enabled,
    errorCode: state.errorCode,
    suspended: state.suspended,
    poster,
    retry,
    getAdjust,
    setAdjust,
    adjustError,
  };

  return <SharedVideoContext.Provider value={value}>{children}</SharedVideoContext.Provider>;
}

export default SharedVideoProvider;
