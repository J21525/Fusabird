import { getLibraryStatus, saveVideoThumbnail, startScan, updateVideos } from '../../services/adminService.js';
import { refreshVideoIndex } from '../../services/musicVideoService.js';
import { getStreamUrl } from '../../services/subsonicClient.js';
import { SYNC_OK_CONFIDENCE, needsSync } from '../../services/videoSyncStore.js';
import { resolveVideoSong, clearVideoSongCache } from '../../services/videoSongResolver.js';
import { alignInWorker, stopAlignWorker } from './alignClient.js';
import { decodeToMono, fetchBytes } from './audioDecode.js';
import { probeVideo } from './videoProbe.js';

// Video sync plugin. Runs only when an administrator asks for it (Administration → Videos):
//  1. Has the server scan the library, so new, changed and deleted videos are known.
//  2. Reads the duration of each new video and creates its thumbnail.
//  3. Finds each video's song, compares both audio tracks and works out the offset and speed
//     (videoTime = offset + audioTime × rate). The player applies them automatically.
// Results are saved on the server as they are ready, for every user. Videos are not played here; only their audio is
// analyzed.

const SCAN_POLL_MS = 1000;
const MAX_VIDEO_BYTES = 400 * 1024 * 1024;
const PROBE_CONCURRENCY = 2;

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
  const base = { mtime: entry.mtime };

  if (entry.offset !== null || entry.rate !== null) {
    return { ...base, status: 'manual', message: 'The file name already sets offset or rate.' };
  }
  if (entry.size > MAX_VIDEO_BYTES) {
    return { ...base, status: 'failed', message: 'The file is larger than 400 MB: re-encode it to 720p.' };
  }

  report('Looking up the song…');
  const song = await resolveVideoSong(index, entry);
  throwIfAborted(signal);
  if (!song) return { ...base, status: 'no-song', message: "The song wasn't found in the library." };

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
    duration: videoAudio.duration,
    message: status === 'ok' ? '' : "Couldn't be aligned reliably: adjust it by hand or use [offset=…] tags.",
  };
};

const scanLibrary = async (signal) => {
  let status = await startScan();
  while (status.scanning) {
    await new Promise((resolve) => setTimeout(resolve, SCAN_POLL_MS));
    throwIfAborted(signal);
    status = await getLibraryStatus();
  }
  return refreshVideoIndex();
};

// mode: 'new' (new or changed videos only) | 'all' (reanalyze everything)
export const runVideoSync = async ({ mode = 'new', signal, onProgress = () => {} } = {}) => {
  throwIfAborted(signal);

  /* 1) Catalog */
  onProgress({ phase: 'scan', message: 'Scanning the library…' });
  const index = await scanLibrary(signal);
  clearVideoSongCache();

  /* 2) Duration and thumbnail */
  const toProbe = index.entries.filter((entry) => mode === 'all' || !entry.thumbnail || entry.probedMtime !== entry.mtime);
  let probed = 0;
  await runPool(toProbe, PROBE_CONCURRENCY, async (entry) => {
    throwIfAborted(signal);
    onProgress({ phase: 'probe', index: probed, total: toProbe.length, item: entry.fileName, message: 'Reading duration and thumbnail…' });
    const { duration, thumbnail } = await probeVideo(entry.url).catch(() => ({ duration: null, thumbnail: null }));
    if (thumbnail) await saveVideoThumbnail(entry.key, thumbnail);
    await updateVideos({ items: [{ path: entry.key, probe: { duration, mtime: entry.mtime } }] });
    probed += 1;
    onProgress({ phase: 'probe', index: probed, total: toProbe.length, item: entry.fileName, message: 'Done' });
  });

  /* 3) Audio alignment */
  const pending = index.entries.filter((entry) => mode === 'all' || needsSync(entry));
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
      record = { mtime: entry.mtime, status: 'failed', message: error.message };
    }
    const { duration, ...sync } = record;
    await updateVideos({ items: [{ path: entry.key, sync, ...(duration ? { probe: { duration, mtime: entry.mtime } } : {}) }] });

    summary.analyzed += 1;
    if (record.status === 'ok') summary.ok += 1;
    else if (record.status === 'low') summary.low += 1;
    else if (record.status === 'no-song') summary.noSong += 1;
    else if (record.status === 'manual') summary.manual += 1;
    else summary.failed += 1;
    onProgress({ phase: 'analyze', index: position + 1, total: pending.length, item: entry.fileName, message: 'Done' });
  }

  onProgress({ phase: 'done', message: 'Sync finished' });
  return summary;
};

export const cancelVideoSyncWork = () => stopAlignWorker();
