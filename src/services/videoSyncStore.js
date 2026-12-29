import { dbGet, dbSet } from './appDb.js';

// Video data in the local database:
//  video-sync  → audio analysis result per video:   { status, offset, rate, confidence, songId, ... }
//  video-meta  → known duration and size per video: { duration, size, mtime }
// The key is the file's path inside MusicVideos ("Artist/Album/Title.mp4").

const SYNC_KEY = 'video-sync';
const META_KEY = 'video-meta';

// Automatic sync is applied from this confidence (0 to 1) upwards
export const SYNC_OK_CONFIDENCE = 0.55;

export const readSyncMap = () => dbGet(SYNC_KEY) ?? {};
export const writeSyncMap = (map) => dbSet(SYNC_KEY, map);
export const readMetaMap = () => dbGet(META_KEY) ?? {};
export const writeMetaMap = (map) => dbSet(META_KEY, map);

// Video time at audio time 0, and its speed: videoTime = offset + audioTime × rate.
// File name tags ([offset=…], [rate=…]) take precedence; without them the automatic sync is used if it is reliable.
export const getVideoTiming = (video) => {
  if (video.offset !== null || video.rate !== null) return { offset: video.offset ?? 0, rate: video.rate ?? 1, source: 'tag' };
  const sync = readSyncMap()[video.key];
  if (sync?.status === 'ok') return { offset: sync.offset, rate: sync.rate, source: 'auto' };
  return { offset: 0, rate: 1, source: 'none' };
};

// Collection summary for the Library panel
export const summarizeVideos = (entries) => {
  const syncMap = readSyncMap();
  const metaMap = readMetaMap();
  const summary = { count: entries.length, knownDuration: 0, knownCount: 0, ok: 0, low: 0, noSong: 0, failed: 0, manual: 0, pending: 0 };

  entries.forEach((entry) => {
    const meta = metaMap[entry.key];
    if (meta?.duration) {
      summary.knownDuration += meta.duration;
      summary.knownCount += 1;
    }
    const record = syncMap[entry.key];
    if (!record || record.mtime !== entry.mtime) summary.pending += 1;
    else if (record.status === 'ok') summary.ok += 1;
    else if (record.status === 'low') summary.low += 1;
    else if (record.status === 'no-song') summary.noSong += 1;
    else if (record.status === 'manual') summary.manual += 1;
    else summary.failed += 1;
  });
  return summary;
};
