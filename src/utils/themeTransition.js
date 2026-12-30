import { flushSync } from 'react-dom';
import { prefersLessMotion } from './motion.js';

const DURATION_MS = 450;

// Applies a change of colors that grows as a circle from the element that was pressed. Another change can start halfway.
export const changeThemeFrom = (element, applyChange) => {
  if (!document.startViewTransition || prefersLessMotion()) {
    applyChange();
    return;
  }
  const box = element.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const transition = document.startViewTransition(() => flushSync(applyChange));
  transition.ready
    .then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: DURATION_MS, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' },
      ),
    )
    .catch(() => {}); // skipped by a newer change
};
