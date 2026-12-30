import './generalToggle.css';

// Accessible on/off switch (role="switch")
function Toggle({ checked, onChange, label, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle${checked ? ' active' : ''}`}
      disabled={disabled}
      onClick={(event) => onChange(!checked, event)}
    >
      <span className="toggle-knob" />
    </button>
  );
}

export default Toggle;
