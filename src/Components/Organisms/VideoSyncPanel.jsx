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
import '../Organisms/VideoSyncPanel.css';

const STATUS_LABELS = {
  ok: 'Synced',
  low: 'Low confidence',
  'no-song': 'No song found',
  failed: 'Failed',
  manual: 'Manual (tags)',
};

const PHASE_LABELS = { scan: 'Looking for videos', probe: 'Reading durations and thumbnails', analyze: 'Analyzing audio', done: 'Finished' };

const number = (value) => value.toLocaleString('en');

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
      setMessage(`Done: ${result.analyzed} analyzed, ${result.ok} synced, ${result.low} low confidence, ${result.noSong} without a song, ${result.failed} failed.`);
    } catch (error) {
      setMessage(error.name === 'AbortError' ? 'Sync cancelled. Results so far have been kept.' : `Stopped: ${error.message}`);
    } finally {
      cancelVideoSyncWork();
      setIsRunning(false);
      setProgress(null);
      refreshVideoIndex().catch(() => {});
    }
  };

  const percent = progress?.total ? Math.round((progress.index / progress.total) * 100) : null;
  const problems = entries.filter((entry) => ['low', 'failed', 'no-song'].includes(entry.sync?.status));

  return (
    <section className="video-sync-panel">
      <Text text="Music videos" variant="section" />

      <div className="stats-grid">
        <StatCard label="Videos in the library" value={number(summary.count)} />
        <StatCard
          label="Total duration"
          value={summary.knownCount > 0 ? formatDuration(Math.round(summary.knownDuration / 60)) : '—'}
          hint={summary.knownCount < summary.count ? `Measured on ${summary.knownCount} of ${summary.count}` : undefined}
        />
        <StatCard label="Synced" value={number(summary.ok + summary.manual)} hint={summary.manual > 0 ? `${summary.manual} with tags` : undefined} />
        <StatCard label="Pending" value={number(summary.pending)} />
        <StatCard label="Need attention" value={number(summary.low + summary.noSong + summary.failed)} />
      </div>

      <Text
        text={
          summary.lastSync
            ? `Last sync: ${relativeTime(summary.lastSync)}. New videos appear with each library scan; press “Sync videos” to align them with their songs and create their thumbnails.`
            : 'Press “Sync videos” to align the videos with their songs and create their thumbnails.'
        }
      />

      <div className="video-sync-actions">
        <Button text="Sync videos" variant="primary" icon="refresh" onClick={() => start('new')} disabled={isRunning} />
        <Button text="Reanalyze all" onClick={() => start('all')} disabled={isRunning} />
        {isRunning && <Button text="Cancel" onClick={() => abortRef.current?.abort()} />}
      </div>

      {isRunning && progress && (
        <div className="video-sync-progress" role="status" aria-live="polite">
          <div className="video-sync-progress-head">
            <strong>{PHASE_LABELS[progress.phase] ?? 'Working'}</strong>
            {progress.total > 0 && <span>{progress.index} / {progress.total}</span>}
          </div>
          <div className="video-sync-bar">
            <div className="video-sync-bar-fill" style={{ width: `${percent ?? 8}%` }} />
          </div>
          <small>{[progress.item, progress.message].filter(Boolean).join(' · ')}</small>
        </div>
      )}

      {message && <p className="video-sync-message" role="status">{message}</p>}

      {problems.length > 0 && (
        <div className="video-sync-problems">
          <Text text="Videos that need attention" variant="song" />
          <ul>
            {problems.map((entry) => {
              const record = entry.sync;
              return (
                <li key={entry.key}>
                  <span className="video-sync-problem-name">{entry.path.join(' / ')}</span>
                  <span className="video-sync-problem-status">{STATUS_LABELS[record.status]}</span>
                  <small>{record.message}</small>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <Text text="The analysis compares each video's audio with its song and saves the offset and speed for every user. It runs in this browser, so keep the page open until it finishes." />
    </section>
  );
}

export default VideoSyncPanel;
