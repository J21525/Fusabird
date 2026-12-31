import { useState } from 'react';
import { UiContext } from './UiContext.js';
import { COMPACT_QUERY } from '../config/nowPlayingOptions.js';
import { useBackToClose } from '../hooks/useBackToClose.js';
import { useMediaQuery } from '../hooks/useMediaQuery.js';
import { usePlayer } from '../hooks/usePlayer.js';
import { runTransition } from '../utils/viewTransition.js';

// UI state shared across areas: side panel, now-playing screen and settings.
// The queue and the lyrics are in one place at a time: the side panel, or the now-playing screen while it is open.
function UiProvider({ children }) {
  const [sidePanel, setSidePanel] = useState(null); // null | 'lyrics' | 'queue'
  const [isNowPlayingOpen, setIsNowPlayingOpen] = useState(false);
  const [nowPlayingView, setNowPlayingView] = useState(null); // null: the default one of the screen
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // Whether a video was on when the now-playing screen was minimized (decides if the mini player appears)
  const [isWatchingVideo, setWatchingVideo] = useState(false);

  // A window opened by a page (Dialog.jsx): the function that closes it
  const [dialogClose, setDialogClose] = useState(null);

  const closeNowPlaying = () => runTransition('screen', () => setIsNowPlayingOpen(false));

  // On small screens the side panel is over the page too
  const isSmall = useMediaQuery('(max-width: 1023px)');
  const isPortrait = useMediaQuery(COMPACT_QUERY);
  const hasTrack = Boolean(usePlayer().currentTrack); // without a song neither of them is shown
  useBackToClose(isSettingsOpen || dialogClose !== null || (hasTrack && (isNowPlayingOpen || (isSmall && sidePanel !== null))), () => {
    if (isNowPlayingOpen) closeNowPlaying();
    if (isSmall) setSidePanel(null);
    setIsSettingsOpen(false);
    dialogClose?.();
  });

  const openNowPlaying = () =>
    runTransition('screen', () => {
      // The screen continues with what the panel had. In portrait it starts with the cover
      if (isPortrait) setNowPlayingView(null);
      else if (sidePanel) setNowPlayingView(sidePanel);
      setSidePanel(null);
      setIsNowPlayingOpen(true);
    });

  const value = {
    sidePanel,
    toggleSidePanel: (name) => {
      if (isNowPlayingOpen && hasTrack) setNowPlayingView(name);
      else setSidePanel((current) => (current === name ? null : name));
    },
    closeSidePanel: () => setSidePanel(null),
    isNowPlayingOpen,
    openNowPlaying,
    closeNowPlaying,
    nowPlayingView,
    setNowPlayingView,
    isWatchingVideo,
    setWatchingVideo,
    setDialogClose,
    isSettingsOpen,
    openSettings: () => setIsSettingsOpen(true),
    closeSettings: () => setIsSettingsOpen(false),
  };

  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export default UiProvider;
