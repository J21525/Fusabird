import { useEffect } from 'react';

const FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea, [tabindex="0"]';

// Keeps the keyboard inside a dialog while it is open, and returns it to where it was when it closes.
// ref: the dialog, which needs tabIndex={-1}
export const useDialogFocus = (ref, isOpen = true) => {
  useEffect(() => {
    const dialog = ref.current;
    if (!isOpen || !dialog) return undefined;
    const opener = document.activeElement;
    dialog.focus({ preventScroll: true });

    const keepInside = (event) => {
      if (event.key !== 'Tab') return;
      const items = [...dialog.querySelectorAll(FOCUSABLE)].filter((item) => item.offsetParent && !item.closest('[inert]'));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      const isOutside = !dialog.contains(current) || current === dialog;
      if (event.shiftKey && (isOutside || current === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (isOutside || current === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', keepInside);
    return () => {
      document.removeEventListener('keydown', keepInside);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [ref, isOpen]);
};
