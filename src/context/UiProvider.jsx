import { useState } from 'react';
import { UiContext } from './UiContext.js';
import { runTransition } from '../utils/viewTransition.js';

// UI state shared across areas: side panel, now-playing screen and settings
function UiProvider({ children }) {
  const [sidePanel, setSidePanel] = useState(null); // null | 'lyrics' | 'queue'
  const [isNowPlayingOpen, setIsNowPlayingOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // Whether a video was on when the now-playing screen was minimized (decides if the mini player appears)
  const [isWatchingVideo, setWatchingVideo] = useState(false);

  const value = {
    sidePanel,
    toggleSidePanel: (name) => setSidePanel((current) => (current === name ? null : name)),
    closeSidePanel: () => setSidePanel(null),
    isNowPlayingOpen,
    openNowPlaying: () => runTransition('screen', () => setIsNowPlayingOpen(true)),
    closeNowPlaying: () => runTransition('screen', () => setIsNowPlayingOpen(false)),
    isWatchingVideo,
    setWatchingVideo,
    isSettingsOpen,
    openSettings: () => setIsSettingsOpen(true),
    closeSettings: () => setIsSettingsOpen(false),
  };

  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export default UiProvider;
