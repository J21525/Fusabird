import { useLayoutEffect, useRef } from 'react';
import { prefersLessMotion } from '../../utils/motion.js';
import '../Molecules/SegmentedControl.css';

// Button group with a single active option (text size, density...). The highlight slides to the option that is chosen.
function SegmentedControl({ options, value, onChange, label }) {
  const groupRef = useRef(null);
  const pressedFromRef = useRef(null); // where the highlight was when an option was pressed

  const choose = (nextValue) => {
    pressedFromRef.current = groupRef.current.querySelector('.segmented-pill')?.getBoundingClientRect() ?? null;
    onChange(nextValue);
  };

  useLayoutEffect(() => {
    const from = pressedFromRef.current;
    const pill = groupRef.current.querySelector('.segmented-pill');
    pressedFromRef.current = null;
    if (!from || !pill || prefersLessMotion()) return;
    const to = pill.getBoundingClientRect();
    pill.animate(
      [
        { left: `${from.left - to.left}px`, top: `${from.top - to.top}px`, width: `${from.width}px`, height: `${from.height}px` },
        { left: 0, top: 0, width: `${to.width}px`, height: `${to.height}px` },
      ],
      { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  }, [value]);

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
