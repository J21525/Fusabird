import Icon from './generalIcon.jsx';
import '../Atoms/generalbutton.css';

// icon (optional): icon name from generalIcon.jsx
function Button({ text, variant = 'secondary', onClick, active = false, icon, disabled = false, submit = false }) {
  const content = (
    <>
      {icon && <Icon name={icon} size={18} />}
      {text}
    </>
  );

  if (variant == 'primary') {
    return (
      <button type={submit ? 'submit' : 'button'} className="btn-primary" onClick={onClick} disabled={disabled}>
        {content}
      </button>
    );
  }
  if (variant == 'bar') {
    return (
      <button type="button" className={`btn-bar ${active ? 'active' : ''}`} onClick={onClick} aria-pressed={active}>
        {content}
      </button>
    );
  }
  return (
    <button type={submit ? 'submit' : 'button'} className="btn-secondary" onClick={onClick} disabled={disabled}>
      {content}
    </button>
  );
}

export default Button;
