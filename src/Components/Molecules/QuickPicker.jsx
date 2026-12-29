import '../Molecules/QuickPicker.css';

// Single-choice grid with a name and short description per option (visualizer type, EQ preset...).
// options: [{ value, label, description?, fontFamily? }]  (fontFamily previews the option in that typeface)
function QuickPicker({ options, value, onChange, label, compact = false }) {
  return (
    <div
      className={`quick-picker${compact ? ' compact' : ''}`}
      role="radiogroup"
      aria-label={label}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          className={`quick-picker-option${option.value === value ? ' active' : ''}`}
          onClick={() => onChange(option.value)}
        >
          <span
            className="quick-picker-label"
            style={option.fontFamily ? { fontFamily: option.fontFamily } : undefined}
          >
            {option.label}
          </span>
          {option.description && (
            <span
              className="quick-picker-description"
              style={option.fontFamily ? { fontFamily: option.fontFamily } : undefined}
            >
              {option.description}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export default QuickPicker;
