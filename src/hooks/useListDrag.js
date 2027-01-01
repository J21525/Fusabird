import { useEffect, useRef } from 'react';
import { animateList } from '../utils/motion.js';

const EDGE_PX = 48; // distance to the edge where the list starts scrolling
const SCROLL_STEP = 9; // pixels per frame

// Reorders a list by dragging the handle of each row, or with the arrow keys while the handle has the focus.
// Rows need the same height. The rows are moved with styles while dragging; the order only changes on release.
// onMove(from, to)
export const useListDrag = (scrollRef, onMove) => {
  const dragRef = useRef(null);

  const stop = () => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    cancelAnimationFrame(drag.frame);
    drag.controller.abort();
    const commit = () => {
      drag.list.classList.remove('is-sorting');
      drag.row.classList.remove('is-dragged');
      for (const row of drag.rows) row.style.transform = '';
      if (drag.to !== drag.from && !drag.isCancelled) onMove(drag.from, drag.to);
    };
    animateList(drag.list, commit);
  };

  // Leaves nothing running if the list closes halfway
  useEffect(
    () => () => {
      cancelAnimationFrame(dragRef.current?.frame);
      dragRef.current?.controller.abort();
      dragRef.current = null;
    },
    [],
  );

  const start = (event, from) => {
    if (event.button !== 0 || dragRef.current) return;
    const row = event.currentTarget.closest('li');
    const list = row.parentElement;
    const scroller = scrollRef.current;
    const controller = new AbortController();
    const drag = {
      row,
      list,
      rows: [...list.children],
      from,
      to: from,
      startY: event.clientY,
      pointerY: event.clientY,
      startScroll: scroller.scrollTop,
      height: row.offsetHeight,
      controller,
      isCancelled: false,
    };
    dragRef.current = drag;
    const covered = parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0; // by a bar in front of the list
    event.preventDefault(); // no text selection
    event.currentTarget.focus({ focusVisible: false });
    list.classList.add('is-sorting');
    row.classList.add('is-dragged');

    const paint = () => {
      const box = scroller.getBoundingClientRect();
      // Only the way it is being dragged: a row can also be taken near an edge
      if (drag.pointerY < Math.min(drag.startY, box.top + covered + EDGE_PX)) scroller.scrollTop -= SCROLL_STEP;
      else if (drag.pointerY > Math.max(drag.startY, box.bottom - EDGE_PX)) scroller.scrollTop += SCROLL_STEP;

      const last = drag.rows.length - 1;
      const wanted = drag.pointerY - drag.startY + scroller.scrollTop - drag.startScroll;
      const offset = Math.max(-from * drag.height, Math.min((last - from) * drag.height, wanted));
      row.style.transform = `translateY(${offset}px)`;

      const to = Math.max(0, Math.min(last, from + Math.round(offset / drag.height)));
      if (to !== drag.to) {
        // Only the rows between the old and the new place change
        for (let index = Math.min(from, to, drag.to); index <= Math.max(from, to, drag.to); index += 1) {
          if (index === from) continue;
          const shift = index > from && index <= to ? -1 : index < from && index >= to ? 1 : 0;
          drag.rows[index].style.transform = shift ? `translateY(${shift * drag.height}px)` : '';
        }
        drag.to = to;
      }
      drag.frame = requestAnimationFrame(paint);
    };
    drag.frame = requestAnimationFrame(paint);

    const options = { signal: controller.signal };
    const cancel = () => {
      drag.isCancelled = true;
      stop();
    };
    window.addEventListener('pointermove', (move) => { drag.pointerY = move.clientY; }, options);
    window.addEventListener('pointerup', stop, options);
    window.addEventListener('pointercancel', cancel, options);
    window.addEventListener(
      'keydown',
      (key) => {
        if (key.key !== 'Escape') return;
        key.stopPropagation(); // Escape also closes the now-playing screen
        cancel();
      },
      { ...options, capture: true },
    );
  };

  const moveWithKeys = (event, from, count) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step) return;
    // The arrows also change the volume
    event.preventDefault();
    event.stopPropagation();
    const to = from + step;
    if (to < 0 || to >= count) return;
    const handle = event.currentTarget;
    animateList(handle.closest('ul'), () => onMove(from, to));
    handle.focus();
    handle.closest('li').scrollIntoView({ block: 'nearest' });
  };

  return { start, moveWithKeys };
};
