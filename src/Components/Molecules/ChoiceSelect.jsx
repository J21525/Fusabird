// Dropdown for settings with many values (fonts, styles...)
function ChoiceSelect({ options, value, onChange, label }) {
  return (
    <select
      className="choice-select"
      value={value}
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export default ChoiceSelect;
