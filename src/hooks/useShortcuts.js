import { useEffect, useRef } from 'react';
import { findShortcutAction, isTypingTarget } from '../config/shortcuts.js';
import { useFavorites } from './useFavorites.js';
import { usePlayback } from './usePlayback.js';
import { usePlayer } from './usePlayer.js';
import { useSettings } from './useSettings.js';
import { useUi } from './useUi.js';

const SEEK_SECONDS = 10;
const VOLUME_STEP = 0.05;
// Keys that repeat while held down
const REPEATABLE = new Set(['seekBack', 'seekForward', 'volumeUp', 'volumeDown']);

// Global playback shortcuts. The now-playing screen handles its own (lyrics, queue, close).
export const useShortcuts = () => {
  const { currentTrack, playNext, toggleShuffle, cycleRepeatMode } = usePlayer();
  const { togglePlay, stop, previous, seekTo, volume, changeVolume, toggleMute, getAudioElement } = usePlayback();
  const { isNowPlayingOpen, openNowPlaying, closeNowPlaying, toggleSidePanel } = useUi();
  const { toggleFavorite } = useFavorites();
  const { settings, updateSetting } = useSettings();
  const handlersRef = useRef({});

  // Always call the handlers from the latest render
  useEffect(() => {
    const seekBy = (delta) => {
      const audio = getAudioElement();
      if (audio) seekTo(Math.max(0, Math.min(audio.duration || Infinity, audio.currentTime + delta)));
    };
    handlersRef.current = {
      playPause: togglePlay,
      stop,
      previous,
      next: playNext,
      shuffle: toggleShuffle,
      repeat: cycleRepeatMode,
      seekBack: () => seekBy(-SEEK_SECONDS),
      seekForward: () => seekBy(SEEK_SECONDS),
      volumeUp: () => changeVolume(Math.min(1, Math.round((volume + VOLUME_STEP) * 100) / 100)),
      volumeDown: () => changeVolume(Math.max(0, Math.round((volume - VOLUME_STEP) * 100) / 100)),
      mute: toggleMute,
      favorite: () => currentTrack && toggleFavorite(currentTrack, document.querySelector('.player-heart button')),
      nowPlaying: () => (isNowPlayingOpen ? closeNowPlaying() : openNowPlaying()),
      video: () => updateSetting('musicVideos', !settings.musicVideos),
      // With the now-playing screen open, lyrics and queue are handled there (they switch its side view)
      lyrics: () => !isNowPlayingOpen && toggleSidePanel('lyrics'),
      queue: () => !isNowPlayingOpen && toggleSidePanel('queue'),
    };
  });

  useEffect(() => {
    const handleKeyDown = (event) => {
      // Whatever has the focus already used the key, or a dialog covers the player
      if (event.defaultPrevented || document.querySelector('[aria-modal="true"]')) return;
      if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
      const action = findShortcutAction(event);
      const handler = action && handlersRef.current[action];
      if (!handler) return;
      if (event.repeat && !REPEATABLE.has(action)) return;
      // Space and Enter already activate a focused button or link, so don't fire the action twice
      if (action === 'playPause' && event.key === ' ' && event.target instanceof HTMLElement && ['BUTTON', 'A'].includes(event.target.tagName)) return;
      event.preventDefault();
      handler();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
};
