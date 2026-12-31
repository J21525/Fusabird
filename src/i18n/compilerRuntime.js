import { c as createCache } from 'react/compiler-runtime';
import { language } from './index.js';

// The React compiler keeps the parts of each component that don't depend on its props or state, and to it a text such as
// t('Play') never changes. This is its own cache with the language written at the end: with another language it
// starts empty, so the next render reads every text again. vite.config.js puts it in the place of the original.
const EMPTY = Symbol.for('react.memo_cache_sentinel');

export const c = (size) => {
  const cache = createCache(size + 1);
  if (cache[size] !== language) {
    cache.fill(EMPTY);
    cache[size] = language;
  }
  return cache;
};
