import { useState } from 'react';
import { UiContext } from './UiContext.js';
import { useBackToClose } from '../hooks/useBackToClose.js';
import { useMediaQuery } from '../hooks/useMediaQuery.js';
import { usePlayer } from '../hooks/usePlayer.js';
import { runTransition } from '../utils/viewTransition.js';

// UI state shared across areas: side panel, now-playing screen and settings
function UiProvider({ children }) {
  const [sidePanel, setSidePanel] = useState(null); // null | 'lyrics' | 'queue'
  const [isNowPlayingOpen, setIsNowPlayingOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // Whether a video was on when the now-playing screen was minimized (decides if the mini player appears)
  const [isWatchingVideo, setWatchingVideo] = useState(false);

  const closeNowPlaying = () => runTransition('screen', () => setIsNowPlayingOpen(false));

  // On small screens the side panel is over the page too
  const isSmall = useMediaQuery('(max-width: 1023px)');
  const hasTrack = Boolean(usePlayer().currentTrack); // without a song neither of them is shown
  useBackToClose(isSettingsOpen || (hasTrack && (isNowPlayingOpen || (isSmall && sidePanel !== null))), () => {
    if (isNowPlayingOpen) closeNowPlaying();
    if (isSmall) setSidePanel(null);
    setIsSettingsOpen(false);
  });

  const value = {
    sidePanel,
    toggleSidePanel: (name) => setSidePanel((current) => (current === name ? null : name)),
    closeSidePanel: () => setSidePanel(null),
    isNowPlayingOpen,
    openNowPlaying: () => runTransition('screen', () => setIsNowPlayingOpen(true)),
    closeNowPlaying,
    isWatchingVideo,
    setWatchingVideo,
    isSettingsOpen,
    openSettings: () => setIsSettingsOpen(true),
    closeSettings: () => setIsSettingsOpen(false),
  };

  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export default UiProvider;
