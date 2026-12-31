import { useRef } from 'react';
import { useSlidingPill } from '../../hooks/useSlidingPill.js';
import '../Molecules/SegmentedControl.css';

// Button group with a single active option (text size, density...). The highlight slides to the option that is chosen.
function SegmentedControl({ options, value, onChange, label }) {
  const groupRef = useRef(null);
  const markPosition = useSlidingPill(groupRef, '.segmented-pill', value);

  const choose = (nextValue) => {
    markPosition();
    onChange(nextValue);
  };

  return (
    <div className="segmented" role="radiogroup" aria-label={label} ref={groupRef}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          className={`segmented-option${option.value === value ? ' active' : ''}`}
          onClick={() => choose(option.value)}
        >
          {option.value === value && <span className="segmented-pill" aria-hidden="true" />}
          {option.label}
        </button>
      ))}
    </div>
  );
}

export default SegmentedControl;
