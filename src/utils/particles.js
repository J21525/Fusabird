import { prefersLessMotion } from './motion.js';

const BRAND = ['#FF4A32', '#FFC21A', '#2A4BFF', '#FF8A1F'];
const between = (min, max) => min + Math.random() * (max - min);

// Each kind returns its particles: start and movement in pixels, size, color, duration and delay
const KINDS = {
  // Ring of dots around the button
  favorite: (box) =>
    Array.from({ length: 12 }, (_, index) => {
      const angle = (index / 12) * Math.PI * 2;
      const distance = index % 2 ? 26 : 40;
      return {
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
        dx: Math.cos(angle) * distance,
        dy: Math.sin(angle) * distance,
        size: index % 2 ? 6 : 9,
        color: BRAND[index % BRAND.length],
        duration: 680,
        delay: 60,
      };
    }),
  // A few pieces that fall
  unfavorite: (box) =>
    Array.from({ length: 7 }, (_, index) => ({
      x: box.left + box.width / 2 + (index - 3) * 3,
      y: box.top + box.height / 2,
      dx: (index - 3) * 6,
      dy: between(18, 34),
      size: 6,
      color: 'var(--heart)',
      duration: 620,
      delay: 0,
    })),
  // Dots that rise from the button
  add: (box) =>
    Array.from({ length: 8 }, (_, index) => ({
      x: box.left + box.width * between(0.2, 0.8),
      y: box.top + box.height / 2,
      dx: between(-14, 14),
      dy: between(-46, -24),
      size: index % 2 ? 5 : 7,
      color: BRAND[index % BRAND.length],
      duration: 600,
      delay: index * 18,
    })),
  // The element breaks into dust, from left to right
  remove: (box) => {
    const count = Math.min(72, Math.max(36, Math.round((box.width * box.height) / 500)));
    return Array.from({ length: count }, () => {
      const place = Math.random();
      return {
        x: box.left + box.width * place,
        y: between(box.top, box.bottom),
        dx: between(10, 60),
        dy: between(-38, 16),
        size: between(4, 10),
        color: ['var(--heart)', 'var(--text-muted)', 'var(--text)', '#FF8A1F'][Math.floor(Math.random() * 4)],
        duration: between(560, 900),
        delay: place * 120,
      };
    });
  },
};

// Particles over the page, from an element. They are removed when they end and never receive clicks.
// kind: 'favorite' | 'unfavorite' | 'add' | 'remove'
export const burst = (element, kind) => {
  if (!element || prefersLessMotion()) return;
  const full = element.getBoundingClientRect();
  // Only the part on the screen
  const top = Math.max(0, full.top);
  const bottom = Math.min(window.innerHeight, full.bottom);
  if (full.width === 0 || bottom <= top) return;
  const box = { left: full.left, width: full.width, top, bottom, height: bottom - top };

  const layer = document.createElement('div');
  layer.className = 'particle-layer';
  layer.setAttribute('aria-hidden', 'true');
  const animations = KINDS[kind](box).map(({ x, y, dx, dy, size, color, duration, delay }) => {
    const dot = document.createElement('i');
    dot.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;background:${color}`;
    layer.append(dot);
    return [
      dot,
      [
        { transform: 'scale(0.4)', opacity: 1, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        { transform: `translate(${dx * 0.9}px, ${dy * 0.9}px)`, opacity: 1, offset: 0.6, easing: 'ease-in' },
        { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0 },
      ],
      { duration, delay, fill: 'both' },
    ];
  });
  document.body.append(layer);
  Promise.allSettled(animations.map(([dot, frames, options]) => dot.animate(frames, options).finished)).then(() => layer.remove());

  if (kind === 'favorite') {
    element
      .querySelector('svg')
      ?.animate({ transform: ['scale(0.6)', 'scale(1.3)', 'scale(1)'] }, { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
  }
};
