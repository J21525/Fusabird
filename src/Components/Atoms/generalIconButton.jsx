import Icon from './generalIcon.jsx';
import '../Atoms/generalIconButton.css';

// icon: icon name from generalIcon.jsx (e.g. "play")
// shortcut: key shown in the tooltip as "Name (key)"
function IconButton({ icon, label, shortcut, onClick, active = false, size = 22, large = false, disabled = false, spinning = false }) {
  return (
    <button
      type="button"
      className={`btn-icon${active ? ' active' : ''}${large ? ' large' : ''}${spinning ? ' spinning' : ''}`}
      onClick={onClick}
      aria-label={label}
      aria-keyshortcuts={shortcut}
      data-tip={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

export default IconButton;
