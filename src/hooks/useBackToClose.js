import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

// The back button (or gesture, or key) of the device closes what is over the page before leaving the page.
// While something is open there is an extra entry in the browser history, with the address of the same page.
export const useBackToClose = (isOpen, close) => {
  const navigate = useNavigate();
  const location = useLocation();
  const hasEntry = Boolean(location.state?.isOverPage);
  const wasOnEntryRef = useRef(false);
  const leavingRef = useRef(null);
  const closeRef = useRef(close);

  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!hasEntry) leavingRef.current = null;
    if (isOpen && hasEntry) {
      wasOnEntryRef.current = true;
    } else if (isOpen && wasOnEntryRef.current) {
      // Back, or a link to another page
      wasOnEntryRef.current = false;
      closeRef.current();
    } else if (isOpen) {
      navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { state: { isOverPage: true } });
    } else {
      wasOnEntryRef.current = false;
      // Closed with its own button, or an entry left by a link or a reload: the page is the one before
      if (hasEntry && leavingRef.current !== location.key) {
        leavingRef.current = location.key;
        navigate(-1);
      }
    }
  }, [isOpen, hasEntry, location, navigate]);
};
