import { flushSync } from 'react-dom';

const DURATION_MS = 320;
const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

export const prefersLessMotion = () =>
  document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const isOnScreen = (box) => box.height > 0 && box.bottom > 0 && box.top < window.innerHeight;

// Applies a change to a list and moves its rows from where they were to their new place. Rows that arrive from outside
// the screen fade in. It measures what is painted, so another change can start before the previous one ends.
export const animateList = (list, applyChange) => {
  if (!list || prefersLessMotion()) {
    applyChange();
    return;
  }
  const before = new Map();
  for (const row of list.children) {
    const box = row.getBoundingClientRect();
    if (isOnScreen(box)) before.set(row, box);
  }
  flushSync(applyChange);
  // All the measuring goes before all the animating, so the browser calculates the layout once
  const moves = [];
  for (const row of list.children) {
    row.getAnimations().forEach((animation) => animation.id === 'list-move' && animation.cancel());
  }
  for (const row of list.children) {
    const box = row.getBoundingClientRect();
    if (!isOnScreen(box)) continue;
    const old = before.get(row);
    if (!old) moves.push([row, [{ opacity: 0 }, { opacity: 1 }]]);
    else if (Math.abs(old.top - box.top) > 0.5) {
      moves.push([row, [{ transform: `translateY(${old.top - box.top}px)` }, { transform: 'none' }]]);
    }
  }
  moves.forEach(([row, frames]) => row.animate(frames, { id: 'list-move', duration: DURATION_MS, easing: EASING }));
};
