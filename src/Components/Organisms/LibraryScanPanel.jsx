import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Button from '../Atoms/generalbutton.jsx';
import Text from '../Atoms/generalText.jsx';
import StatCard from '../Molecules/StatCard.jsx';
import LibraryTotals from './LibraryTotals.jsx';
import { getLibraryStatus, startScan } from '../../services/adminService.js';
import { useReloadData } from '../../hooks/useReloadData.js';
import '../Organisms/StatsView.css';
import '../Organisms/AdminPanels.css';

const QUERY_KEY = ['admin', 'library'];
const POLL_MS = 1500;

const number = (value) => value.toLocaleString('en');
const plural = (count, word) => `${number(count)} ${word}${count === 1 ? '' : 's'}`;

const describeScan = (scan) => {
  if (!scan) return 'No scan has finished since the server started.';
  const when = new Date(scan.finishedAt).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });
  if (scan.error) return `The scan of ${when} failed. The server log has the details.`;
  const changes = [
    [scan.added, 'added'],
    [scan.updated, 'updated'],
    [scan.moved, 'moved'],
    [scan.missing, 'gone missing'],
  ]
    .filter(([count]) => count > 0)
    .map(([count, label]) => `${number(count)} ${label}`);
  const duration = scan.seconds < 1 ? 'less than a second' : plural(Math.round(scan.seconds), 'second');
  return `Finished on ${when} in ${duration}. Songs: ${changes.length > 0 ? changes.join(', ') : 'no changes'}.`;
};

function LibraryScanPanel() {
  const queryClient = useQueryClient();
  const { clearStoredData } = useReloadData();
  const [scanError, setScanError] = useState('');
  const { data, error, isPending } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: getLibraryStatus,
    staleTime: 0,
    refetchInterval: (query) => (query.state.data?.scanning ? POLL_MS : false),
  });

  const handleScan = async () => {
    setScanError('');
    try {
      queryClient.setQueryData(QUERY_KEY, await startScan());
    } catch (caught) {
      setScanError(caught.message);
    }
  };

  if (isPending) return <Text text="Loading the library status…" />;
  if (error && !data) return <Text text={error.message} />;

  const { counts, lastScan, scanning } = data;

  return (
    <div className="admin-panel">
      <div className="stats-grid">
        <StatCard label="Songs" value={number(counts.songs)} />
        <StatCard label="Albums" value={number(counts.albums)} />
        <StatCard label="Videos" value={number(counts.videos)} />
        {counts.missing > 0 && <StatCard label="Missing songs" value={number(counts.missing)} hint="Kept with their plays in case the files return" />}
      </div>

      <section className="stats-panel">
        <Text text="Library scan" variant="song" />
        <p className="admin-text" aria-live="polite">
          {scanning ? 'Looking for new, changed and missing files…' : describeScan(lastScan)}
        </p>
        <div className="admin-actions">
          <Button text={scanning ? 'Scanning…' : 'Scan now'} variant="primary" disabled={scanning} onClick={handleScan} />
          <Button text="Show changes in the app" icon="refresh" disabled={scanning} onClick={clearStoredData} />
        </div>
        {scanError && <p className="admin-status is-error">{scanError}</p>}
      </section>

      {!scanning && lastScan?.failed > 0 && (
        <section className="stats-panel">
          <Text text={`${plural(lastScan.failed, 'song')} couldn't be read`} variant="song" />
          <p className="admin-text">These files are damaged or aren&apos;t really audio, so they were left out.</p>
          <ul className="admin-files">
            {lastScan.failedFiles.map((path) => (
              <li key={path}>{path}</li>
            ))}
          </ul>
          {lastScan.failed > lastScan.failedFiles.length && (
            <p className="admin-text">And {number(lastScan.failed - lastScan.failedFiles.length)} more, listed in the server log.</p>
          )}
        </section>
      )}

      {!scanning && lastScan?.ignoredVideos > 0 && (
        <section className="stats-panel">
          <Text text={`${plural(lastScan.ignoredVideos, 'video')} skipped`} variant="song" />
          <p className="admin-text">Only .mp4 videos can be played. Convert the others to include them.</p>
        </section>
      )}

      <LibraryTotals scannedAt={lastScan?.finishedAt} />
    </div>
  );
}

export default LibraryScanPanel;
