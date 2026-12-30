import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { isTypingTarget } from '../config/shortcuts.js';

// After going to another page, the keyboard and screen readers start at its content. Writing in the search isn't interrupted.
export const usePageFocus = (ref) => {
  const { pathname } = useLocation();
  const lastRef = useRef(pathname);
  useEffect(() => {
    if (lastRef.current === pathname) return;
    lastRef.current = pathname;
    if (!isTypingTarget(document.activeElement)) ref.current?.focus({ preventScroll: true });
  }, [ref, pathname]);
};
