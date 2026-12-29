import { dbDelete, dbGet, deleteImage, getImageUrl } from './appDb.js';
import { saveVideoThumbnail, updateVideos } from './adminService.js';
import { getVideoIndex, refreshVideoIndex } from './musicVideoService.js';
import { SETTINGS_KEY, getActiveAccountId } from '../utils/accountStorage.js';

// Before 2.0.0 each browser kept its own video sync, adjustments and thumbnails. The first time an administrator opens
// the app, theirs are moved to the server so nothing has to be analyzed again. What the server already has wins.

const LEGACY_KEYS = ['video-sync', 'video-offsets', 'video-meta', 'video-catalog'];
const thumbnailId = (key) => `vthumb:${key}`;

// Dates used to come from an HTTP header, without milliseconds
const isSameFile = (entry, record) => Math.floor(entry.mtime / 1000) === Math.floor((record?.mtime ?? 0) / 1000);

const toItem = (entry, legacy) => {
  const item = { path: entry.key };
  const record = legacy.sync[entry.key];
  const meta = legacy.meta[entry.key];
  if (legacy.offsets[entry.key] && entry.adjust === 0) item.adjust = legacy.offsets[entry.key];
  if (!entry.sync && record?.status && isSameFile(entry, record)) item.sync = { ...record, mtime: entry.mtime };
  if (!entry.duration && meta?.duration && isSameFile(entry, meta)) item.probe = { duration: meta.duration, mtime: entry.mtime };
  return Object.keys(item).length > 1 ? item : null;
};

let running = null;

const migrate = async () => {
  if (!LEGACY_KEYS.some((key) => dbGet(key))) return;
  const index = await getVideoIndex();
  if (!index || index.size === 0) return;

  const legacy = { sync: dbGet('video-sync') ?? {}, offsets: dbGet('video-offsets') ?? {}, meta: dbGet('video-meta') ?? {} };
  const isFirst = index.entries.every((entry) => !entry.sync && entry.adjust === 0);
  const matching = dbGet(`${SETTINGS_KEY}:${getActiveAccountId()}`)?.videoMatching;
  const items = index.entries.map((entry) => toItem(entry, legacy)).filter(Boolean);
  await updateVideos({ items, ...(isFirst && matching === 'flexible' ? { matching } : {}) });

  for (const entry of index.entries) {
    const url = getImageUrl(thumbnailId(entry.key));
    if (url && !entry.thumbnail && isSameFile(entry, legacy.meta[entry.key])) {
      await saveVideoThumbnail(entry.key, await (await fetch(url)).blob());
    }
  }

  await Promise.all(Object.keys(legacy.meta).map((key) => deleteImage(thumbnailId(key))));
  LEGACY_KEYS.forEach(dbDelete);
  await refreshVideoIndex();
};

export const migrateLocalVideoData = () => {
  running ??= migrate()
    .catch((error) => console.error("The video data of this browser couldn't be moved to the server yet", error))
    .finally(() => {
      running = null;
    });
  return running;
};
