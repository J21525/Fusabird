// Automatic sync is applied from this confidence (0 to 1) upwards
export const SYNC_OK_CONFIDENCE = 0.55;

// Video time at audio time 0, and its speed: videoTime = offset + audioTime × rate.
// File name tags ([offset=…], [rate=…]) take precedence; without them the automatic sync is used if it is reliable.
export const getVideoTiming = (video) => {
  if (video.offset !== null || video.rate !== null) return { offset: video.offset ?? 0, rate: video.rate ?? 1, source: 'tag' };
  if (video.sync?.status === 'ok') return { offset: video.sync.offset, rate: video.sync.rate, source: 'auto' };
  return { offset: 0, rate: 1, source: 'none' };
};

// Whether the video still has to be analyzed: it is new, or the file has changed since
export const needsSync = (entry) => entry.sync?.mtime !== entry.mtime;

// Collection summary for the administration page
export const summarizeVideos = (entries) => {
  const summary = { count: entries.length, knownDuration: 0, knownCount: 0, ok: 0, low: 0, noSong: 0, failed: 0, manual: 0, pending: 0, lastSync: null };
  const counters = { ok: 'ok', low: 'low', 'no-song': 'noSong', manual: 'manual' };

  entries.forEach((entry) => {
    if (entry.duration) {
      summary.knownDuration += entry.duration;
      summary.knownCount += 1;
    }
    if (needsSync(entry)) summary.pending += 1;
    else summary[counters[entry.sync.status] ?? 'failed'] += 1;
    summary.lastSync = Math.max(summary.lastSync ?? 0, entry.sync?.analyzedAt ?? 0) || null;
  });
  return summary;
};
