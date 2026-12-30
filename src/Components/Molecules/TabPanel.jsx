import { useRef } from 'react';
import { useTabMotion } from '../../hooks/useTabMotion.js';

// Content of the chosen tab. It comes in from the side of its tab.
// options: the same ones given to <SegmentedControl />
function TabPanel({ value, options, className, children }) {
  const ref = useRef(null);
  useTabMotion(ref, value, options);
  return (
    <div className={className} ref={ref}>
      {children}
    </div>
  );
}

export default TabPanel;
