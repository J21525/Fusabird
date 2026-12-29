import { MUSIC_VIDEOS_URL, VIDEO_EXTENSIONS } from '../config/musicVideos.js';
import { dbDelete, dbGet, dbSet } from './appDb.js';
import { buildVideoIndex, parseVideoPath } from '../utils/musicVideoMatching.js';

// Video catalog. /MusicVideos is walked (Artist → Album → files) by reading nginx's JSON "autoindex" (or the Vite
// plugin's): [{ name, type: 'file'|'directory', mtime, size }]. Only folders are requested, never the videos.
// The scan is manual ("Sync videos"); its result is kept in the local database and used from then on.

const CATALOG_KEY = 'video-catalog';
const WALK_CONCURRENCY = 6;
const MAX_DEPTH = 3; // Artist / Album / (disc) / file

const dirUrl = (segments) =>
  `${MUSIC_VIDEOS_URL}/${segments.map((segment) => encodeURIComponent(segment)).join('/')}${segments.length ? '/' : ''}`;

const fetchDirectory = async (segments) => {
  try {
    const response = await fetch(dirUrl(segments), { headers: { Accept: 'application/json' }, cache: 'no-cache' });
    if (!response.ok) return [];
    const list = await response.json();
    return Array.isArray(list) ? list.filter((item) => typeof item?.name === 'string') : [];
  } catch {
    return [];
  }
};

const isVideoFile = (name) => VIDEO_EXTENSIONS.includes(name.split('.').pop().toLowerCase());

const LITE_PATTERN = /\.lite(\.[^./]+)$/i;
const withoutExtension = (path) => path.join('/').replace(/\.[^./]+$/, '');

// Walks the folders with at most 6 concurrent requests
const walkLibrary = async () => {
  const found = [];
  const queue = [[]];

  const worker = async () => {
    while (queue.length > 0) {
      const segments = queue.shift();
      const items = await fetchDirectory(segments);
      items.forEach((item) => {
        if (item.type === 'directory') {
          if (segments.length < MAX_DEPTH) queue.push([...segments, item.name]);
        } else if (isVideoFile(item.name)) {
          const path = [...segments, item.name];
          found.push({
            ...parseVideoPath(path, { mtime: Date.parse(item.mtime) || 0, size: Number(item.size) || 0 }),
            url: `${MUSIC_VIDEOS_URL}/${path.map((segment) => encodeURIComponent(segment)).join('/')}`,
          });
        }
      });
    }
  };

  await Promise.all(Array.from({ length: WALK_CONCURRENCY }, worker));

  // "Title.lite.mp4" is the lite version of "Title.mp4": it is linked to the original, not listed separately
  const originals = new Map();
  const lites = [];
  found.forEach((entry) => {
    if (LITE_PATTERN.test(entry.fileName)) lites.push(entry);
  });
  found.forEach((entry) => {
    if (!LITE_PATTERN.test(entry.fileName)) originals.set(withoutExtension(entry.path), entry);
  });
  lites.forEach((lite) => {
    const baseName = lite.fileName.replace(LITE_PATTERN, '');
    const original = originals.get([...lite.path.slice(0, -1), baseName].join('/'));
    if (original) original.liteUrl = lite.url;
  });
  return [...originals.values()];
};

let indexPromise = null;

// Scans the video folder and stores the catalog. Only called from "Sync videos" (Statistics → Library).
export const refreshVideoCatalog = async () => {
  const entries = await walkLibrary();
  dbSet(CATALOG_KEY, { fetchedAt: Date.now(), entries });
  indexPromise = null; // rebuild the index from the new catalog next time
  return entries;
};

export const getCatalogInfo = () => {
  const cached = dbGet(CATALOG_KEY);
  return { fetchedAt: cached?.fetchedAt ?? null, count: cached?.entries?.length ?? 0 };
};

// Search index, built once per session from the stored catalog. Empty when there is no catalog.
export const getVideoIndex = () => {
  if (!indexPromise) indexPromise = Promise.resolve(buildVideoIndex(dbGet(CATALOG_KEY)?.entries ?? []));
  return indexPromise;
};

/* Manual sync adjustment (per file, on this device) */

export const VIDEO_OFFSETS_KEY = 'video-offsets';

export const readVideoAdjust = (key) => dbGet(VIDEO_OFFSETS_KEY)?.[key] ?? 0;

export const saveVideoAdjust = (key, seconds) => {
  const offsets = { ...(dbGet(VIDEO_OFFSETS_KEY) ?? {}) };
  if (seconds === 0) delete offsets[key];
  else offsets[key] = Math.round(seconds * 10) / 10;
  dbSet(VIDEO_OFFSETS_KEY, offsets);
};
