import { useLayoutEffect, useRef } from 'react';
import { prefersLessMotion } from '../utils/motion.js';

const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

// Brings the content of a tab in from the side where its tab is. Nothing moves the first time.
// options: [{ value }] in the order of the tabs
export const useTabMotion = (ref, value, options) => {
  const lastRef = useRef(value);
  useLayoutEffect(() => {
    const from = options.findIndex((option) => option.value === lastRef.current);
    const to = options.findIndex((option) => option.value === value);
    lastRef.current = value;
    if (from === to || !ref.current || prefersLessMotion()) return;
    ref.current.animate(
      [{ opacity: 0, transform: `translateX(${to > from ? 32 : -32}px)` }, { opacity: 1, transform: 'none' }],
      { duration: 300, easing: EASING },
    );
  }, [ref, value, options]);
};

// Brings in the cover and the texts of the new song, one after another, from the side it comes from in the queue
export const useTrackMotion = (ref, trackId, index, selector, distance) => {
  const lastRef = useRef({ trackId, index });
  useLayoutEffect(() => {
    const last = lastRef.current;
    lastRef.current = { trackId, index };
    if (last.trackId === trackId || !last.trackId || !ref.current || prefersLessMotion()) return;
    const side = index >= last.index ? 1 : -1;
    ref.current.querySelectorAll(selector).forEach((element, order) =>
      element.animate(
        [{ opacity: 0, transform: `translateX(${side * distance}px)` }, { opacity: 1, transform: 'none' }],
        { duration: 380, delay: order * 50, easing: EASING, fill: 'backwards' },
      ),
    );
  }, [ref, trackId, index, selector, distance]);
};
