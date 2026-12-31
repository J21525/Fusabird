import { useLayoutEffect, useRef } from 'react';
import { prefersLessMotion } from '../utils/motion.js';

// Slides the highlight of a group of options to the one that is chosen.
// selector: the highlight, drawn inside the active option and as large as it.
// markPosition() goes right before the change, because the previous highlight disappears with it.
export const useSlidingPill = (groupRef, selector, value) => {
  const fromRef = useRef(null);
  const markPosition = () => {
    fromRef.current = groupRef.current?.querySelector(selector)?.getBoundingClientRect() ?? null;
  };

  useLayoutEffect(() => {
    const from = fromRef.current;
    const pill = groupRef.current?.querySelector(selector);
    fromRef.current = null;
    if (!from || !pill || prefersLessMotion()) return;
    const to = pill.getBoundingClientRect();
    pill.animate(
      [
        { left: `${from.left - to.left}px`, top: `${from.top - to.top}px`, width: `${from.width}px`, height: `${from.height}px` },
        { left: 0, top: 0, width: `${to.width}px`, height: `${to.height}px` },
      ],
      { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  }, [groupRef, selector, value]);

  return markPosition;
};
