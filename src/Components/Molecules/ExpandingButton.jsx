import { useCallback, useRef, useState } from 'react';
import Icon from '../Atoms/generalIcon.jsx';
import { useCloseMenu } from '../../hooks/useCloseMenu.js';
import { t } from '../../i18n/index.js';
import '../Molecules/ExpandingButton.css';

// Round button that opens sideways to show more buttons. It closes with its X or by pressing anywhere else
// actions: [{ label, icon, onClick }]
function ExpandingButton({ label, actions, disabled = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const close = useCallback(() => setIsOpen(false), []);
  useCloseMenu(containerRef, isOpen, close);

  return (
    <div ref={containerRef} className={`expanding${isOpen ? ' is-open' : ''}`} role="group" aria-label={label}>
      <button
        type="button"
        className="expanding-toggle"
        aria-label={isOpen ? t('Show fewer options') : label}
        aria-expanded={isOpen}
        disabled={disabled}
        onClick={() => setIsOpen((open) => !open)}
      >
        <Icon name={isOpen ? 'close' : 'plus'} size={20} />
      </button>
      <div className="expanding-content" inert={!isOpen}>
        <div>
          {actions.map((action) => (
            <button key={action.label} type="button" className="expanding-action" onClick={action.onClick}>
              <Icon name={action.icon} size={18} />
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default ExpandingButton;
