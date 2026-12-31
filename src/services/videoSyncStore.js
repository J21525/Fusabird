import { t } from '../i18n/index.js';

// Automatic sync is applied from this confidence (0 to 1) upwards
export const SYNC_OK_CONFIDENCE = 0.55;

const isManual = (entry) => entry.source === 'manual';

// Whether the video still has to be analyzed: it is new, or the file has changed since. Manual sync is never replaced.
export const needsSync = (entry) => !isManual(entry) && entry.sync?.mtime !== entry.mtime;

export const needsAttention = (entry) =>
  entry.songs.length === 0 || (!isManual(entry) && ['low', 'failed'].includes(entry.sync?.status));

export const videoStatus = (entry) => {
  if (entry.songs.length === 0) return t('No song found');
  if (isManual(entry)) return t('Manual');
  if (needsSync(entry)) return t('Pending||video');
  return { ok: t('Synced||video'), low: t('Low confidence') }[entry.sync.status] ?? t('Failed');
};

// Collection summary for the administration page
export const summarizeVideos = (entries) => {
  const summary = { count: entries.length, knownDuration: 0, knownCount: 0, synced: 0, manual: 0, attention: 0, pending: 0, lastSync: null };

  entries.forEach((entry) => {
    if (entry.duration) {
      summary.knownDuration += entry.duration;
      summary.knownCount += 1;
    }
    if (needsSync(entry)) summary.pending += 1;
    if (needsAttention(entry)) summary.attention += 1;
    if (isManual(entry)) summary.manual += 1;
    if (entry.source !== 'none') summary.synced += 1;
    summary.lastSync = Math.max(summary.lastSync ?? 0, entry.sync?.analyzedAt ?? 0) || null;
  });
  return summary;
};
