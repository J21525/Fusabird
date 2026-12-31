import { t } from '../../i18n/index.js';

function Input({ placeholder = t('Type here...'), type = 'text', value, onChange, label }) {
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
