import { flushSync } from 'react-dom';
import { prefersLessMotion } from './motion.js';

let latest = 0;

// Applies a change of the interface with a transition of the whole page. Another one can start halfway.
// kind: 'theme' | 'screen'. It is set on <html> meanwhile, and index.css has the animation of each one.
// Returns the transition, or null where they aren't available or the user prefers less motion.
export const runTransition = (kind, applyChange) => {
  if (!document.startViewTransition || prefersLessMotion()) {
    applyChange();
    return null;
  }
  const root = document.documentElement;
  latest += 1;
  const id = latest;
  root.dataset.transition = kind;
  const transition = document.startViewTransition(() => flushSync(applyChange));
  transition.ready.catch(() => {}); // skipped by a newer change
  transition.finished
    .catch(() => {})
    .then(() => {
      if (id === latest) delete root.dataset.transition;
    });
  return transition;
};
