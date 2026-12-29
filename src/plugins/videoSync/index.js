import { getStreamUrl } from '../../services/navidromeClient.js';
import { deleteImage, getImageUrl, saveImage } from '../../services/appDb.js';
import { refreshVideoCatalog } from '../../services/musicVideoService.js';
import {
  SYNC_OK_CONFIDENCE,
  readMetaMap,
  readSyncMap,
  writeMetaMap,
  writeSyncMap,
} from '../../services/videoSyncStore.js';
import { resolveVideoSong, clearVideoSongCache } from '../../services/videoSongResolver.js';
import { buildVideoIndex } from '../../utils/musicVideoMatching.js';
import { alignInWorker, stopAlignWorker } from './alignClient.js';
import { decodeToMono, fetchBytes } from './audioDecode.js';
import { probeVideo } from './videoProbe.js';

// Video sync plugin. Runs only on request (Statistics → Library):
//  1. Scans the MusicVideos folder and updates the catalog (new, changed and deleted videos).
//  2. Reads the duration of each new video and stores its thumbnail (used by the cards, with no further downloads).
//  3. Finds each video's song in Navidrome, compares both audio tracks and stores the offset and speed
//     (videoTime = offset + audioTime × rate). The player applies them automatically.
// Everything is kept in the local database. Videos are not played here; only their audio is analyzed.

const MAX_VIDEO_BYTES = 400 * 1024 * 1024;
const PROBE_CONCURRENCY = 2;

const thumbnailId = (key) => `vthumb:${key}`;

const throwIfAborted = (signal) => {
  if (signal?.aborted) throw new DOMException('Sync cancelled', 'AbortError');
};

const runPool = async (items, size, task) => {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(size, queue.length) }, async () => {
      while (queue.length > 0) {
        await task(queue.shift());
      }
    }),
  );
};

// Fetches a lightweight version of the song (96 kbps mp3) for the comparison, or the original if the server can't convert it
const fetchSongAudio = async (songId, signal) => {
  try {
    return await fetchBytes(getStreamUrl(songId, { format: 'mp3', maxBitRate: 96 }), { signal });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    return fetchBytes(getStreamUrl(songId), { signal });
  }
};

const analyzeEntry = async (index, entry, signal, report) => {
  const base = { analyzedAt: Date.now(), mtime: entry.mtime, size: entry.size };

  if (entry.offset !== null || entry.rate !== null) {
    return { ...base, status: 'manual', message: 'The file name already sets offset or rate.' };
  }
  if (entry.size > MAX_VIDEO_BYTES) {
    return { ...base, status: 'failed', message: 'The file is larger than 400 MB: re-encode it to 720p.' };
  }

  report('Looking up the song in Navidrome…');
  const song = await resolveVideoSong(index, entry);
  throwIfAborted(signal);
  if (!song) return { ...base, status: 'no-song', message: "The song wasn't found in Navidrome." };

  report("Downloading the song's audio…");
  const songAudio = await decodeToMono(await fetchSongAudio(song.id, signal));
  throwIfAborted(signal);

  report('Downloading the video to analyze its audio…');
  const videoBytes = await fetchBytes(entry.url, { signal, onProgress: (fraction) => report(`Downloading the video… ${Math.round(fraction * 100)} %`) });
  throwIfAborted(signal);

  report("Decoding the video's audio…");
  let videoAudio;
  try {
    videoAudio = await decodeToMono(videoBytes);
  } catch {
    return { ...base, status: 'failed', songId: song.id, message: "The browser couldn't decode this video's audio." };
  }
  throwIfAborted(signal);

  report('Aligning audio…');
  const result = await alignInWorker(songAudio, videoAudio);
  const status = result.confidence >= SYNC_OK_CONFIDENCE ? 'ok' : 'low';
  return {
    ...base,
    status,
    offset: result.offset,
    rate: result.rate,
    confidence: result.confidence,
    songId: song.id,
    songDuration: songAudio.duration,
    duration: videoAudio.duration,
    message: status === 'ok' ? '' : "Couldn't be aligned reliably: adjust it by hand or use [offset=…] tags.",
  };
};

// mode: 'new' (new or changed videos only) | 'all' (reanalyze everything)
export const runVideoSync = async ({ mode = 'new', signal, onProgress = () => {}, onCatalogChanged = () => {} } = {}) => {
  throwIfAborted(signal);

  /* 1) Catalog */
  onProgress({ phase: 'scan', message: 'Scanning the MusicVideos folder…' });
  const entries = await refreshVideoCatalog();
  clearVideoSongCache();
  onCatalogChanged();
  const index = buildVideoIndex(entries);
  const keys = new Set(index.entries.map((entry) => entry.key));

  // Forget files that no longer exist
  const metaMap = readMetaMap();
  const syncMap = readSyncMap();
  Object.keys(metaMap).filter((key) => !keys.has(key)).forEach((key) => {
    delete metaMap[key];
    deleteImage(thumbnailId(key));
  });
  Object.keys(syncMap).filter((key) => !keys.has(key)).forEach((key) => delete syncMap[key]);
  writeMetaMap(metaMap);
  writeSyncMap(syncMap);

  /* 2) Duration and thumbnail */
  const toProbe = index.entries.filter((entry) => {
    const meta = metaMap[entry.key];
    return mode === 'all' || !meta || meta.mtime !== entry.mtime || meta.size !== entry.size || !getImageUrl(thumbnailId(entry.key));
  });
  let probed = 0;
  await runPool(toProbe, PROBE_CONCURRENCY, async (entry) => {
    throwIfAborted(signal);
    onProgress({ phase: 'probe', index: probed, total: toProbe.length, item: entry.fileName, message: 'Reading duration and thumbnail…' });
    try {
      const { duration, thumbnail } = await probeVideo(entry.url);
      if (thumbnail) await saveImage(thumbnailId(entry.key), thumbnail);
      metaMap[entry.key] = { duration, size: entry.size, mtime: entry.mtime };
    } catch {
      metaMap[entry.key] = { duration: 0, size: entry.size, mtime: entry.mtime };
    }
    probed += 1;
    writeMetaMap({ ...metaMap });
    onProgress({ phase: 'probe', index: probed, total: toProbe.length, item: entry.fileName, message: 'Done', changed: true });
  });

  /* 3) Audio alignment */
  const pending = index.entries.filter((entry) => mode === 'all' || !syncMap[entry.key] || syncMap[entry.key].mtime !== entry.mtime);
  const summary = { total: index.entries.length, analyzed: 0, ok: 0, low: 0, failed: 0, noSong: 0, manual: 0 };

  for (let position = 0; position < pending.length; position += 1) {
    const entry = pending[position];
    throwIfAborted(signal);
    const report = (message) => onProgress({ phase: 'analyze', index: position, total: pending.length, item: entry.fileName, message });
    let record;
    try {
      record = await analyzeEntry(index, entry, signal, report);
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      record = { analyzedAt: Date.now(), mtime: entry.mtime, size: entry.size, status: 'failed', message: error.message };
    }
    syncMap[entry.key] = record;
    if (record.duration && metaMap[entry.key]) metaMap[entry.key].duration = record.duration;
    writeSyncMap({ ...syncMap });
    writeMetaMap({ ...metaMap });

    summary.analyzed += 1;
    if (record.status === 'ok') summary.ok += 1;
    else if (record.status === 'low') summary.low += 1;
    else if (record.status === 'no-song') summary.noSong += 1;
    else if (record.status === 'manual') summary.manual += 1;
    else summary.failed += 1;
    onProgress({ phase: 'analyze', index: position + 1, total: pending.length, item: entry.fileName, message: 'Done', changed: true });
  }

  onProgress({ phase: 'done', message: 'Sync finished' });
  onCatalogChanged();
  return summary;
};

export const cancelVideoSyncWork = () => stopAlignWorker();
