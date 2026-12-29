function Input({ placeholder = 'Type here...', type = 'text', value, onChange, label }) {
  return (
    <input
      type={type}
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      className="search-input"
      aria-label={label ?? placeholder}
    />
  );
}

export default Input;
