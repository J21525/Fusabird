import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../Atoms/generalIcon.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import '../Molecules/OptionsMenu.css';

const GAP = 6;
const MARGIN = 8;

// Option of the menu. expanded (optional): the option shows or hides more content
export function MenuAction({ icon, label, onClick, expanded }) {
  return (
    <button type="button" className="menu-action" onClick={onClick} aria-expanded={expanded}>
      <Icon name={icon} size={20} />
      <span>{label}</span>
      {expanded !== undefined && (
        <span className="menu-action-chevron">
          <Icon name="chevron-down" size={20} />
        </span>
      )}
    </button>
  );
}

// Button that opens a menu. The menu is in the top layer of the page, so lists and shelves don't cut it.
// children(close): the content, only mounted while the menu is open
function OptionsMenu({ label, icon = 'more', size, children }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const menuRef = useRef(null);
  const close = useCallback(() => setIsOpen(false), []);

  // Below the button, or above it when there is more room there
  useLayoutEffect(() => {
    if (!isOpen) return;
    const menu = menuRef.current;
    menu.showPopover?.();
    const button = containerRef.current.getBoundingClientRect();
    const below = window.innerHeight - button.bottom - GAP - MARGIN;
    const above = button.top - GAP - MARGIN;
    const isUp = below < Math.min(menu.scrollHeight, 340) && above > below;
    menu.classList.toggle('is-up', isUp);
    menu.style.maxHeight = `${isUp ? above : below}px`;
    menu.style.top = isUp ? 'auto' : `${button.bottom + GAP}px`;
    menu.style.bottom = isUp ? `${window.innerHeight - button.top + GAP}px` : 'auto';
    menu.style.left = `${Math.max(MARGIN, Math.min(window.innerWidth - menu.offsetWidth - MARGIN, button.right - menu.offsetWidth))}px`;
    menu.focus({ preventScroll: true });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOutside = (event) => {
      if (!containerRef.current?.contains(event.target)) close();
    };
    // Writing on a phone also scrolls the page
    const closeOnScroll = (event) => {
      if (!menuRef.current?.contains(event.target) && document.activeElement?.tagName !== 'INPUT') close();
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation(); // Escape also closes the now-playing screen
        close();
        containerRef.current.querySelector('button').focus();
        return;
      }
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (!step || !menuRef.current.contains(document.activeElement)) return;
      event.preventDefault();
      event.stopPropagation(); // the arrows also change the volume
      const options = [...menuRef.current.querySelectorAll('button:not(:disabled), input')].filter((item) => !item.closest('[inert]'));
      const next = options.indexOf(document.activeElement) + step;
      options[next < 0 ? options.length - 1 : next % options.length]?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('scroll', closeOnScroll, true);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', closeOnScroll);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('scroll', closeOnScroll, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', closeOnScroll);
    };
  }, [isOpen, close]);

  return (
    <div className="options-menu" ref={containerRef}>
      <IconButton
        icon={isOpen && icon === 'more' ? 'close' : icon}
        label={label}
        size={size}
        active={isOpen}
        expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      />
      {isOpen && (
        <div className="options-menu-content" popover="manual" ref={menuRef} tabIndex={-1} role="dialog" aria-label={label}>
          {children(close)}
        </div>
      )}
    </div>
  );
}

export default OptionsMenu;
