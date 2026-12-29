import { useSyncExternalStore } from 'react';

// True while the given CSS media query matches, e.g. '(min-width: 1024px)'
export const useMediaQuery = (query) =>
  useSyncExternalStore(
    (onChange) => {
      const mediaQuery = window.matchMedia(query);
      mediaQuery.addEventListener('change', onChange);
      return () => mediaQuery.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
