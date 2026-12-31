import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SharedVideoContext } from './SharedVideoContext.js';
import { usePlayback } from '../hooks/usePlayback.js';
import { useSettings } from '../hooks/useSettings.js';
import { useVideoSync } from '../hooks/useVideoSync.js';
import { updateVideos } from '../services/adminService.js';
import { refreshVideoIndex } from '../services/musicVideoService.js';
import { isSlowConnection } from '../utils/connection.js';
import { t } from '../i18n/index.js';

const NETWORK_RETRY_DELAYS_MS = [1000, 3000, 8000];
const MEDIA_ERR_NETWORK = 2;
const ADJUST_SAVE_DELAY_MS = 600;
const SLOT_CHANGE_MS = 400;
const SNAPSHOT_WIDTH = 960;
const SMALL_SCREEN_PX = 800;
// Changing the quality: how often the next file is checked, and how long it may take to be ready
const CHANGE_TICK_MS = 50;
const CHANGE_LIMIT_MS = 12_000;
// `errors` (url → code), `tooHeavy` (urls the connection can't keep up with) and `suspendedUrl` belong to a file, so
// another quality of the same video can still be played
const DEFAULT_STATE = { errors: {}, tooHeavy: [], suspendedUrl: null, userAllowed: false };

const createVideoElement = () => {
  const element = document.createElement('video');
  element.muted = true;
  element.playsInline = true;
  element.preload = 'auto';
  element.disablePictureInPicture = true;
  element.disableRemotePlayback = true;
  element.className = 'shared-video';
  return element;
};

// The files of a video, from the best picture to the lightest: the original, "Title.medium.mp4" and "Title.lite.mp4"
const getVersions = (video) => [video.url, video.mediumUrl, video.liteUrl].filter(Boolean);

// Whether 720p fills the large view, so the original wouldn't look better
const isSmallScreen = () => Math.min(window.innerHeight, (window.innerWidth * 9) / 16) * (window.devicePixelRatio || 1) <= SMALL_SCREEN_PX;

// Automatic: the lightest file in the mini player and left column, and in the large view the best one that the screen
// and the connection can use. A better file that is already playing is kept: changing it would mean loading again.
const pickUrl = (video, variant, quality, playingUrl) => {
  const versions = getVersions(video);
  if (quality === 'original') return video.url;
  if (quality === 'medium') return video.mediumUrl ?? video.url;
  if (quality === 'saver') return versions.at(-1);
  const large = isSmallScreen() || isSlowConnection() ? (video.mediumUrl ?? video.url) : video.url;
  const wanted = variant === 'full' ? large : versions.at(-1);
  const playing = versions.indexOf(playingUrl);
  return playing >= 0 && playing < versions.indexOf(wanted) ? playingUrl : wanted;
};

// The current frame, to show it while another file loads
const takeSnapshot = (element) => {
  if (element.readyState < 2 || !element.videoWidth) return null;
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, SNAPSHOT_WIDTH / element.videoWidth);
  canvas.width = Math.round(element.videoWidth * scale);
  canvas.height = Math.round(element.videoHeight * scale);
  try {
    canvas.getContext('2d').drawImage(element, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.8);
  } catch {
    return null; // a video from another address can't be copied
  }
};

const unload = (player) => {
  if (!player.getAttribute('src')) return;
  player.pause();
  player.removeAttribute('src');
  player.load();
};

// Loads `url` in another element while `current` keeps playing, and calls `onReady` when both are at the same moment.
// `onLate` is called if it takes too long. Returns a function that cancels it.
const prepareChange = (current, url, { onReady, onLate, onError }) => {
  const next = createVideoElement();
  let lead = 0.5;
  let seekAt = 0;
  let isFinished = false;
  const startedAt = Date.now();
  const seek = () => {
    seekAt = Date.now();
    const target = current.currentTime + (current.paused ? 0 : lead);
    next.currentTime = Number.isFinite(next.duration) ? Math.min(target, next.duration) : target;
  };
  const finish = (callback, ...args) => {
    if (isFinished) return; // the next one may already be the current one
    isFinished = true;
    clearInterval(timer);
    next.onerror = null;
    next.onloadedmetadata = null;
    callback(...args);
  };
  const cancel = () => finish(() => unload(next));
  const timer = setInterval(() => {
    if (Date.now() - startedAt > CHANGE_LIMIT_MS) {
      finish(onLate, next);
      return;
    }
    if (!seekAt || next.seeking || next.readyState < 3) return;
    const ahead = next.currentTime - current.currentTime;
    const isStuck = !current.paused && current.readyState < 3; // useVideoSync puts the next one in place
    // The current one can also run out of data or be moved to another part of the song
    if (!isStuck && (ahead < -0.15 || ahead > lead + 0.5)) {
      lead = Math.min(4, Math.max(lead, ((Date.now() - seekAt) / 1000) * 1.3));
      seek();
    } else if (isStuck || current.paused || ahead <= 0.05) finish(onReady, next);
  }, CHANGE_TICK_MS);
  next.onloadedmetadata = seek;
  next.onerror = () => {
    const code = next.error?.code ?? 4;
    cancel();
    onError(code);
  };
  next.src = url;
  return cancel;
};

// One <video> element for the whole app. The slots (VideoSlot) in the large screen, video view and mini player only
// provide a container: the element is moved between them without reloading, so the video is downloaded once and view
// changes are instant. A change of quality loads in a second element, which then takes its place. Audio sync and connection handling also live here.
function SharedVideoProvider({ children }) {
  const { settings } = useSettings();
  const { getAudioElement } = usePlayback();
  const [element, setElement] = useState(createVideoElement);
  const videoRef = useRef(element);
  const label = t('Music video (muted)');
  useEffect(() => {
    element.setAttribute('aria-label', label);
  }, [element, label]);
  const keyRef = useRef(null);
  const urlRef = useRef(null);
  const loadedKeyRef = useRef(null);
  const networkRetriesRef = useRef(0);
  const [playingUrl, setPlayingUrl] = useState(null);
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
    setStates((all) => {
      const current = all[key] ?? DEFAULT_STATE;
      return { ...all, [key]: { ...current, ...(typeof patch === 'function' ? patch(current) : patch) } };
    });
  }, []);

  // Loading follows the current settings; the "Load video" button only authorizes this video
  const autoAllowed = settings.videoLoadMode === 'always' || (settings.videoLoadMode === 'auto' && !isSlowConnection());
  const pickedUrl = video ? pickUrl(video, active.variant, settings.videoQuality, playingUrl) : null;
  // A lighter file takes over when one can't be played or the connection can't keep up with it
  const versions = video ? getVersions(video) : [];
  const options = settings.videoQuality === 'original' ? versions.slice(0, 1) : versions.slice(versions.indexOf(pickedUrl));
  const playable = options.filter((option) => !state.errors[option]);
  const usable = playable.filter((option) => !state.tooHeavy.includes(option));
  const url = usable[0] ?? playable.at(-1) ?? pickedUrl;
  const canUseLighter = usable.length > 1;
  const errorCode = state.errors[url] ?? null;
  const suspended = Boolean(video) && state.suspendedUrl === url;
  const enabled = Boolean(video) && (autoAllowed || state.userAllowed) && !suspended && errorCode === null;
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
  const key = video?.key ?? null;
  useEffect(() => {
    const player = videoRef.current;
    if (!enabled) {
      if (key) {
        unload(player);
        return undefined;
      }
      // Without a slot it may only be moving to another view, which would download it again
      const timer = setTimeout(() => unload(videoRef.current), SLOT_CHANGE_MS);
      return () => clearTimeout(timer);
    }
    if (player.getAttribute('src') !== url) {
      // A file that is too heavy would take the connection from the next one
      const canKeepPlaying = player.readyState >= 2 && !player.error && !state.tooHeavy.includes(player.getAttribute('src'));
      if (loadedKeyRef.current === key && canKeepPlaying) {
        const swap = (next) => {
          next.poster = takeSnapshot(player) ?? poster;
          if (!player.paused) next.play().catch(() => {});
          player.replaceWith(next);
          unload(player);
          videoRef.current = next;
          setElement(next);
          setPlayingUrl(url);
        };
        return prepareChange(player, url, {
          onReady: swap,
          onLate: (next) => {
            if (!canUseLighter) {
              swap(next);
              return;
            }
            unload(next);
            patchState(key, (current) => ({ tooHeavy: [...current.tooHeavy, url] }));
          },
          onError: (code) => patchState(key, (current) => ({ errors: { ...current.errors, [url]: code } })),
        });
      }
      const snapshot = loadedKeyRef.current === key ? takeSnapshot(player) : null;
      player.poster = snapshot ?? poster;
      player.src = url;
      loadedKeyRef.current = key;
    }
    return undefined;
  }, [enabled, key, url, poster, canUseLighter, state.tooHeavy, patchState]);

  /* Errors. An interrupted download is retried a few times before asking the user. */
  useEffect(() => {
    keyRef.current = key;
    // A video that was paused by a slow connection gets another chance the next time it is shown
    return () => {
      if (key) patchState(key, { suspendedUrl: null });
    };
  }, [key, patchState]);

  useEffect(() => {
    urlRef.current = enabled ? url : null;
    networkRetriesRef.current = 0;
  }, [enabled, url]);

  useEffect(() => {
    let timer = null;
    const handleError = () => {
      const src = element.getAttribute('src');
      if (!keyRef.current || !src) return;
      const code = element.error?.code ?? 4;
      const delay = NETWORK_RETRY_DELAYS_MS[networkRetriesRef.current];
      if (code !== MEDIA_ERR_NETWORK || delay === undefined) {
        patchState(keyRef.current, (current) => ({ errors: { ...current.errors, [src]: code } }));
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
      setPlayingUrl(element.getAttribute('src'));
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
    if (key) patchState(key, (current) => (canUseLighter ? { tooHeavy: [...current.tooHeavy, url] } : { suspendedUrl: url }));
  }, [key, url, canUseLighter, patchState]);

  /* Audio sync (runs once, wherever the video is shown) */
  const adjust = video ? (adjusts[video.key] ?? video.adjust) : 0;
  useVideoSync(videoRef, {
    enabled,
    element,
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
    if (keyRef.current) patchState(keyRef.current, { errors: {}, tooHeavy: [], suspendedUrl: null, userAllowed: true });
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
    errorCode,
    suspended,
    poster,
    retry,
    getAdjust,
    setAdjust,
    adjustError,
  };

  return <SharedVideoContext.Provider value={value}>{children}</SharedVideoContext.Provider>;
}

export default SharedVideoProvider;
