import Icon from '../Atoms/generalIcon.jsx';
import '../Molecules/ThemeOption.css';

// Theme preview: three color bands and the name
function ThemeOption({ label, colors, isSelected, onSelect }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={isSelected}
      className={`theme-option${isSelected ? ' active' : ''}`}
      onClick={onSelect}
    >
      <span className="theme-swatch" aria-hidden="true">
        {colors.map((color) => (
          <span key={color} style={{ backgroundColor: color }} />
        ))}
        {isSelected && (
          <span className="theme-check">
            <Icon name="check" size={16} />
          </span>
        )}
      </span>
      <span className="theme-label">{label}</span>
    </button>
  );
}

export default ThemeOption;
