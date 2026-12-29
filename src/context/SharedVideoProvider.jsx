import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SharedVideoContext } from './SharedVideoContext.js';
import { usePlayback } from '../hooks/usePlayback.js';
import { useSettings } from '../hooks/useSettings.js';
import { useVideoSync } from '../hooks/useVideoSync.js';
import { updateVideos } from '../services/adminService.js';
import { refreshVideoIndex } from '../services/musicVideoService.js';
import { isSlowConnection } from '../utils/connection.js';

const NETWORK_RETRY_DELAYS_MS = [1000, 3000, 8000];
const MEDIA_ERR_NETWORK = 2;
const ADJUST_SAVE_DELAY_MS = 600;
const DEFAULT_STATE = { errorCode: null, suspended: false, userAllowed: false, preferLite: false };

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
  const urlRef = useRef(null);
  const networkRetriesRef = useRef(0);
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
  const pickedUrl = video ? pickUrl(video, active.variant, settings.videoQuality) : null;
  // The lite version takes over when the connection can't keep up with the original
  const canUseLite = Boolean(video?.liteUrl) && pickedUrl !== video.liteUrl && settings.videoQuality !== 'original';
  const url = canUseLite && state.preferLite ? video.liteUrl : pickedUrl;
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

  /* Errors. An interrupted download is retried a few times before asking the user. */
  const key = video?.key ?? null;
  useEffect(() => {
    keyRef.current = key;
    networkRetriesRef.current = 0;
    // A video that was paused by a slow connection gets another chance the next time it is shown
    return () => {
      if (key) patchState(key, { suspended: false });
    };
  }, [key, patchState]);

  useEffect(() => {
    urlRef.current = enabled ? url : null;
  }, [enabled, url]);

  useEffect(() => {
    let timer = null;
    const handleError = () => {
      const src = element.getAttribute('src');
      if (!keyRef.current || !src) return;
      const code = element.error?.code ?? 4;
      const delay = NETWORK_RETRY_DELAYS_MS[networkRetriesRef.current];
      if (code !== MEDIA_ERR_NETWORK || delay === undefined) {
        patchState(keyRef.current, { errorCode: code });
        return;
      }
      networkRetriesRef.current += 1;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (urlRef.current === src) element.src = src; // useVideoSync puts it back in position
      }, delay);
    };
    const handlePlaying = () => {
      networkRetriesRef.current = 0;
    };
    element.addEventListener('error', handleError);
    element.addEventListener('playing', handlePlaying);
    return () => {
      clearTimeout(timer);
      element.removeEventListener('error', handleError);
      element.removeEventListener('playing', handlePlaying);
    };
  }, [element, patchState]);

  const handleStarved = useCallback(() => {
    if (key) patchState(key, canUseLite && !state.preferLite ? { preferLite: true } : { suspended: true });
  }, [key, canUseLite, state.preferLite, patchState]);

  /* Audio sync (runs once, wherever the video is shown) */
  const adjust = video ? (adjusts[video.key] ?? video.adjust) : 0;
  useVideoSync(videoRef, {
    enabled,
    getAudio: getAudioElement,
    offset: (video?.offset ?? 0) + adjust,
    rate: video?.rate ?? 1,
    loop: Boolean(video?.loop),
    audioWaitsVideo: settings.audioWaitsVideo,
    videoWaitsAudio: settings.videoWaitsAudio,
    onHoldChange: setHolding,
    onStarved: handleStarved,
  });

  const register = useCallback((slot) => {
    setSlots((list) => [...list.filter((item) => item.id !== slot.id), slot]);
  }, []);
  const unregister = useCallback((id) => setSlots((list) => list.filter((item) => item.id !== id)), []);

  const retry = useCallback(() => {
    networkRetriesRef.current = 0;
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
        // The catalog has it now. Keeping it here would hide later changes to the sync
        .then(() => setAdjusts((current) => Object.fromEntries(Object.entries(current).filter(([path, value]) => path !== key || value !== seconds))))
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
