import { getCoverBlob, putCoverBlob } from './appDb.js';

// Local cover cache. Cover URLs carry the session token, which changes on every sign-in, so the browser cache can't
// reuse them. Covers are stored in the local database under a stable key (id + size) instead, and each one is
// downloaded from the server only once, even across sign-outs and reloads.

const MAX_PARALLEL = 6;
const objectUrls = new Map(); // key → object URL already created
const inFlight = new Map(); // key → pending promise
const waiting = [];
let running = 0;

const stableKey = (url) => {
  try {
    const parsed = new URL(url, window.location.origin);
    if (!parsed.pathname.endsWith('/getCoverArt')) return null;
    return `${parsed.searchParams.get('id')}@${parsed.searchParams.get('size') ?? 0}`;
  } catch {
    return null;
  }
};

// Caps concurrent downloads so neither the server nor the connection is saturated
const schedule = (task) =>
  new Promise((resolve, reject) => {
    const run = () => {
      running += 1;
      task()
        .then(resolve, reject)
        .finally(() => {
          running -= 1;
          waiting.shift()?.();
        });
    };
    if (running < MAX_PARALLEL) run();
    else waiting.push(run);
  });

const load = async (url, key) => {
  const stored = await getCoverBlob(key);
  if (stored) return URL.createObjectURL(stored);
  const blob = await schedule(async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Cover unavailable (${response.status})`);
    return response.blob();
  });
  putCoverBlob(key, blob);
  return URL.createObjectURL(blob);
};

// Returns a URL ready for an <img>. On failure it returns the original URL and the image loads the regular way.
export const getCachedCoverUrl = (url) => {
  const key = stableKey(url);
  if (!key) return Promise.resolve(url);
  if (objectUrls.has(key)) return Promise.resolve(objectUrls.get(key));
  if (!inFlight.has(key)) {
    inFlight.set(
      key,
      load(url, key)
        .then((local) => {
          objectUrls.set(key, local);
          return local;
        })
        .catch(() => url)
        .finally(() => inFlight.delete(key)),
    );
  }
  return inFlight.get(key);
};

export const isCoverUrl = (url) => stableKey(url) !== null;
