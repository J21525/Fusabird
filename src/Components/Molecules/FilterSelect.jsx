import { useRef } from 'react';
import Icon from '../Atoms/generalIcon.jsx';
import Select from '../Atoms/generalSelect.jsx';
import '../Molecules/FilterBar.css';

// List of options with the look of a filter. isOn: whether it is filled, like a pressed filter.
// prefix: a word before the chosen option, when it doesn't say what it is for
function FilterSelect({ label, prefix, options, value, isOn = Boolean(value), onChange }) {
  const ref = useRef(null);
  return (
    <span className={`filter-select${isOn ? ' is-active' : ''}`} ref={ref}>
      {prefix && (
        <span className="filter-select-prefix" aria-hidden="true" onClick={() => ref.current.querySelector('select').showPicker?.()}>
          {prefix}
        </span>
      )}
      <Select label={label} options={options} value={value} onChange={onChange} />
      <Icon name="chevron-down" size={18} />
    </span>
  );
}

export default FilterSelect;
