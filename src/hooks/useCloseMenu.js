import { useEffect, useRef } from 'react';
import { useUi } from './useUi.js';

// Only one menu is open at a time: it closes when something else is pressed or focused, and when another screen opens
export const useCloseMenu = (containerRef, isOpen, close) => {
  const { isNowPlayingOpen, sidePanel, isSettingsOpen } = useUi();
  const screen = `${isNowPlayingOpen} ${sidePanel} ${isSettingsOpen}`;
  const screenRef = useRef(screen);

  useEffect(() => {
    if (screenRef.current === screen) return;
    screenRef.current = screen;
    close();
  }, [screen, close]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOutside = (event) => {
      if (!containerRef.current?.contains(event.target)) close();
    };
    // While it goes down, so nothing on the page can stop it first
    document.addEventListener('pointerdown', closeOutside, true);
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside, true);
      document.removeEventListener('focusin', closeOutside);
    };
  }, [containerRef, isOpen, close]);
};
