import { useRef, useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import Button from '../Atoms/generalbutton.jsx';
import StatCard from '../Molecules/StatCard.jsx';
import { useVideoLibrary } from '../../hooks/useVideoLibrary.js';
import { cancelVideoSyncWork, runVideoSync } from '../../plugins/videoSync/index.js';
import { refreshVideoIndex } from '../../services/musicVideoService.js';
import { summarizeVideos } from '../../services/videoSyncStore.js';
import { formatDuration } from '../../utils/statsAggregation.js';
import { relativeTime } from '../../utils/timeLabels.js';
import { locale, localized, t } from '../../i18n/index.js';
import '../Organisms/VideoSyncPanel.css';

const PHASE_LABELS = localized(() => ({ scan: t('Looking for videos'), probe: t('Reading durations and thumbnails'), analyze: t('Analyzing audio'), done: t('Finished') }));

const number = (value) => value.toLocaleString(locale);

// Administration → Videos: video count, total duration and the sync action
function VideoSyncPanel() {
  const { index } = useVideoLibrary();
  const [progress, setProgress] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [message, setMessage] = useState('');
  const abortRef = useRef(null);

  const entries = index?.entries ?? [];
  const summary = summarizeVideos(entries);

  const start = async (mode) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);
    setMessage('');
    try {
      const result = await runVideoSync({
        mode,
        signal: controller.signal,
        onProgress: setProgress,
      });
      setMessage(t('Done: {analyzed} analyzed, {ok} synced, {low} low confidence, {noSong} without a song, {failed} failed.', result));
    } catch (error) {
      setMessage(error.name === 'AbortError' ? t('Sync cancelled. Results so far have been kept.') : t('Stopped: {reason}', { reason: error.message }));
    } finally {
      cancelVideoSyncWork();
      setIsRunning(false);
      setProgress(null);
      refreshVideoIndex().catch(() => {});
    }
  };

  const percent = progress?.total ? Math.round((progress.index / progress.total) * 100) : null;

  return (
    <section className="video-sync-panel">
      <Text text={t('Music videos')} variant="section" />

      <div className="stats-grid">
        <StatCard label={t('Videos in the library')} value={number(summary.count)} />
        <StatCard
          label={t('Total duration')}
          value={summary.knownCount > 0 ? formatDuration(Math.round(summary.knownDuration / 60)) : '—'}
          hint={summary.knownCount < summary.count ? t('Measured on {known} of {total}', { known: summary.knownCount, total: summary.count }) : undefined}
        />
        <StatCard label={t('Synced')} value={number(summary.synced)} hint={summary.manual > 0 ? t('{count} by hand', { count: summary.manual }) : undefined} />
        <StatCard label={t('Pending')} value={number(summary.pending)} />
        <StatCard label={t('Need attention')} value={number(summary.attention)} />
      </div>

      <Text
        text={
          summary.lastSync
            ? t('Last sync: {time}. New videos appear with each library scan; press “Sync videos” to align them with their songs and create their thumbnails.', { time: relativeTime(summary.lastSync) })
            : t('Press “Sync videos” to align the videos with their songs and create their thumbnails.')
        }
      />

      <div className="video-sync-actions">
        <Button text={t('Sync videos')} variant="primary" icon="refresh" onClick={() => start('new')} disabled={isRunning} />
        <Button text={t('Reanalyze all')} onClick={() => start('all')} disabled={isRunning} />
        {isRunning && <Button text={t('Cancel')} onClick={() => abortRef.current?.abort()} />}
      </div>

      {isRunning && progress && (
        <div className="video-sync-progress" role="status" aria-live="polite">
          <div className="video-sync-progress-head">
            <strong>{PHASE_LABELS[progress.phase] ?? t('Working')}</strong>
            {progress.total > 0 && <span>{progress.index} / {progress.total}</span>}
          </div>
          <div className="video-sync-bar">
            <div className="video-sync-bar-fill" style={{ transform: `scaleX(${(percent ?? 8) / 100})` }} />
          </div>
          <small>{[progress.item, progress.message].filter(Boolean).join(' · ')}</small>
        </div>
      )}

      {message && <p className="video-sync-message" role="status">{message}</p>}

      <Text text={t("The analysis compares each video's audio with its song and saves the delay and speed for every user. What you change by hand is kept. It runs in this browser, so keep the page open until it finishes.")} />
    </section>
  );
}

export default VideoSyncPanel;
