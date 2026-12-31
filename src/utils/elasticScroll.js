import { prefersLessMotion } from './motion.js';

// Elastic end: a page or a list that is already at its end keeps following the wheel or the finger a little,
// and comes back when released.
const LIMIT = 84; // px it can stretch
const RELEASE_MS = 110; // the lower, the faster it returns
// Menus float over the page, and text fields scroll on their own
const EXCLUDED = 'textarea, select, .options-menu-content, [data-no-elastic]';
// iPhone and iPad already do it with the finger
const HAS_NATIVE_TOUCH = CSS.supports('-webkit-touch-callout', 'none');

// The page stretches even when it is short
const isScroller = (element) =>
  element.matches('.content-area') ||
  (element.scrollHeight > element.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(element).overflowY));
const isAtEnd = (element) => element.scrollTop + element.clientHeight >= element.scrollHeight - 1.5;

// The innermost area that scrolls, when neither it nor the ones around it can go further down
const findAtEnd = (target) => {
  let found = null;
  for (let element = target instanceof Element ? target : null; element; element = element.parentElement) {
    if (element.matches(EXCLUDED)) return null;
    if (!isScroller(element)) continue;
    if (!isAtEnd(element)) return null;
    found ??= element;
  }
  return found;
};

export const installElasticScroll = () => {
  let area = null;
  let distance = 0; // what the wheel or the finger has pulled
  let isHeld = false;
  let frame = 0;
  let lastTime = 0;

  // The area moves up and is cut at the top by the same amount, so what is above and below it stays in place
  const draw = () => {
    const shift = Math.round(LIMIT * (1 - Math.exp(-distance / LIMIT)) * 10) / 10;
    area.style.translate = shift ? `0 ${-shift}px` : '';
    area.style.clipPath = shift ? `inset(${shift}px 0 ${-shift}px)` : '';
    area.style.setProperty('--elastic', `${shift}px`);
  };

  const reset = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!area) return;
    distance = 0;
    draw();
    area.style.removeProperty('--elastic');
    area.classList.remove('is-stretched');
    area = null;
  };

  const release = (time) => {
    distance *= Math.exp(-Math.min(64, time - lastTime) / RELEASE_MS);
    lastTime = time;
    if (distance < 0.5) {
      reset();
      return;
    }
    draw();
    frame = requestAnimationFrame(release);
  };

  const startRelease = () => {
    if (frame || !area) return;
    lastTime = performance.now();
    frame = requestAnimationFrame(release);
  };

  const pull = (next, element) => {
    if (area !== element) {
      reset();
      area = element;
      area.classList.add('is-stretched');
    }
    distance = Math.max(0, next);
    draw();
  };

  window.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || event.deltaY <= 0 || isHeld || prefersLessMotion()) return;
      const element = findAtEnd(event.target);
      if (!element) return;
      const step = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      pull(Math.min(LIMIT * 2, (area === element ? distance : 0) + Math.min(step, 120) * 0.35), element);
      startRelease();
    },
    { passive: true },
  );

  if (HAS_NATIVE_TOUCH) return;

  let startY = null;
  let lastTouch = null;
  window.addEventListener(
    'touchstart',
    (event) => {
      startY = null;
      lastTouch = event.touches[0];
    },
    { passive: true },
  );
  window.addEventListener(
    'touchmove',
    (event) => {
      if (event.touches.length !== 1 || prefersLessMotion()) return;
      const touch = event.touches[0];
      const { clientY } = touch;
      if (startY === null) {
        // Counts from where the list ended, not from where the finger started. Swiping a row sideways doesn't count
        const isUpward = lastTouch && lastTouch.clientY - clientY > Math.abs(lastTouch.clientX - touch.clientX);
        lastTouch = touch;
        const element = isUpward && findAtEnd(event.target);
        if (!element) return;
        startY = clientY;
        if (area !== element) pull(0, element);
        isHeld = true;
        cancelAnimationFrame(frame);
        frame = 0;
        return;
      }
      if (!area) return;
      if (isAtEnd(area)) pull(startY - clientY, area);
      else startY = null; // going back up
    },
    { passive: true },
  );
  const letGo = () => {
    startY = null;
    isHeld = false;
    startRelease();
  };
  window.addEventListener('touchend', letGo, { passive: true });
  window.addEventListener('touchcancel', letGo, { passive: true });
};
