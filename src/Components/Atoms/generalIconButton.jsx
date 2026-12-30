import Icon from './generalIcon.jsx';
import '../Atoms/generalIconButton.css';

// icon: icon name from generalIcon.jsx (e.g. "play")
// expanded (optional): whether what the button opens is open
// shortcut: key shown in the tooltip as "Name (key)"
function IconButton({ icon, label, shortcut, onClick, active = false, size = 22, large = false, disabled = false, spinning = false, expanded }) {
  return (
    <button
      type="button"
      className={`btn-icon${active ? ' active' : ''}${large ? ' large' : ''}${spinning ? ' spinning' : ''}`}
      onClick={onClick}
      aria-label={label}
      aria-keyshortcuts={shortcut}
      data-tip={shortcut ? `${label} (${shortcut})` : label}
      aria-expanded={expanded}
      disabled={disabled}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

export default IconButton;
