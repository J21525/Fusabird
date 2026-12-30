import { useEffect, useRef } from 'react';
import { prefersLessMotion } from '../utils/motion.js';

const START_PX = 10; // movement before deciding whether it is a swipe or a scroll
const OPTIONS = { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };

// Swipes a row with the finger. The row shows the text of its data-swipe-right and data-swipe-left attributes behind it
// (see swipe.css). Every action also needs a visible button, because a swipe can't be seen or done with a keyboard.
// right, left: { run(element), leaves } or null. leaves: the row goes out of the screen instead of coming back.
export const useSwipe = ({ right, left }) => {
  const stopRef = useRef(null);
  useEffect(() => () => stopRef.current?.(), []);

  return (event) => {
    if (event.pointerType === 'mouse' || !event.isPrimary || event.target.closest('button:not(.row-play), input, [popover]')) return;
    const row = event.currentTarget;
    const startX = event.clientX;
    const startY = event.clientY;
    const controller = new AbortController();
    let offset = 0;
    let isSwiping = false;

    const stop = () => {
      controller.abort();
      row.classList.remove('is-swiping', 'is-ready');
      row.style.transform = '';
      stopRef.current = null;
    };
    stopRef.current?.();
    stopRef.current = stop;

    const threshold = () => Math.min(130, row.clientWidth * 0.3);
    const move = (moveEvent) => {
      if (moveEvent.pointerId !== event.pointerId) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!isSwiping) {
        if (Math.hypot(dx, dy) < START_PX) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          stop();
          return;
        }
        isSwiping = true;
        row.classList.add('is-swiping');
      }
      // Without an action on that side, the row resists
      offset = (dx > 0 ? right : left) ? dx : dx * 0.15;
      row.style.transform = `translateX(${offset}px)`;
      row.classList.toggle('is-ready', Math.abs(offset) >= threshold());
    };

    const finish = (isCancelled) => {
      if (!isSwiping) {
        stop();
        return;
      }
      // The finger lifts over the row, which would also play it
      const ignoreClick = (click) => {
        click.preventDefault();
        click.stopPropagation();
      };
      row.addEventListener('click', ignoreClick, { capture: true, once: true });
      setTimeout(() => row.removeEventListener('click', ignoreClick, { capture: true }), 80);

      const action = offset > 0 ? right : left;
      const isDone = !isCancelled && action && Math.abs(offset) >= threshold();
      controller.abort();
      const settle = () => {
        if (stopRef.current === stop) stop();
      };
      if (prefersLessMotion()) {
        settle();
        if (isDone) action.run(row);
        return;
      }
      if (isDone && action.leaves) {
        row.animate({ transform: [`translateX(${offset}px)`, `translateX(${Math.sign(offset) * 105}%)`] }, OPTIONS).finished.then(
          () => {
            settle();
            action.run(row);
          },
          settle,
        );
        return;
      }
      row.style.transform = '';
      row.animate({ transform: [`translateX(${offset}px)`, 'none'] }, OPTIONS).finished.then(settle, settle);
      if (isDone) action.run(row);
    };

    const options = { signal: controller.signal };
    window.addEventListener('pointermove', move, options);
    window.addEventListener('pointerup', (up) => up.pointerId === event.pointerId && finish(false), options);
    window.addEventListener('pointercancel', (cancel) => cancel.pointerId === event.pointerId && finish(true), options);
  };
};
