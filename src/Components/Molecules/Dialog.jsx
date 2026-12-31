import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import IconButton from '../Atoms/generalIconButton.jsx';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { useUi } from '../../hooks/useUi.js';
import { t } from '../../i18n/index.js';
import '../Organisms/SettingsDialog.css';
import '../Molecules/Dialog.css';

// Window over a page. It closes with the X, Escape, the back button or by pressing outside.
// footer: ready-made buttons. bodyRef: the part that scrolls
function Dialog({ title, onClose, footer, bodyRef, children }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  const titleId = useId();
  const { setDialogClose } = useUi();
  useDialogFocus(dialogRef);

  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const close = () => closeRef.current();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') close();
    };
    setDialogClose(() => close);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      setDialogClose(null);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [setDialogClose]);

  return createPortal(
    <div className="dialog-backdrop" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="dialog page-dialog" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="dialog-header">
          <h2 id={titleId} className="title-section">
            {title}
          </h2>
          <IconButton icon="close" label={t('Close')} onClick={onClose} />
        </div>
        <div className="dialog-body" ref={bodyRef}>
          {children}
        </div>
        {footer && <div className="dialog-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export default Dialog;
