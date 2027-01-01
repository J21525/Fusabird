import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Button from '../Atoms/generalbutton.jsx';
import Text from '../Atoms/generalText.jsx';
import StatCard from '../Molecules/StatCard.jsx';
import ArtistLookupSetting from './ArtistLookupSetting.jsx';
import LibraryTotals from './LibraryTotals.jsx';
import { getLibraryStatus, startScan } from '../../services/adminService.js';
import { useReloadData } from '../../hooks/useReloadData.js';
import { locale, plural, t } from '../../i18n/index.js';
import '../Organisms/StatsView.css';
import '../Organisms/AdminPanels.css';

const QUERY_KEY = ['admin', 'library'];
const POLL_MS = 1500;

const number = (value) => value.toLocaleString(locale);

const describeScan = (scan) => {
  if (!scan) return t('No scan has finished since the server started.');
  const when = new Date(scan.finishedAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  if (scan.error) return t('The scan of {date} failed. The server log has the details.', { date: when });
  const changes = [
    scan.added > 0 && plural(scan.added, '{count} added', '{count} added||songs'),
    scan.updated > 0 && plural(scan.updated, '{count} updated', '{count} updated||songs'),
    scan.moved > 0 && plural(scan.moved, '{count} moved', '{count} moved||songs'),
    scan.missing > 0 && plural(scan.missing, '{count} gone missing', '{count} gone missing||songs'),
  ].filter(Boolean);
  const duration = scan.seconds < 1 ? t('less than a second') : plural(Math.round(scan.seconds), '{count} second', '{count} seconds');
  return t('Finished on {date} in {duration}. Songs: {changes}.', { date: when, duration, changes: changes.length > 0 ? changes.join(', ') : t('no changes') });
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

  if (isPending) return <Text text={t('Loading the library status…')} />;
  if (error && !data) return <Text text={error.message} />;

  const { counts, lastScan, scanning } = data;

  return (
    <div className="admin-panel">
      <div className="stats-grid">
        <StatCard label={t('Songs')} value={number(counts.songs)} />
        <StatCard label={t('Albums')} value={number(counts.albums)} />
        <StatCard label={t('Videos')} value={number(counts.videos)} />
        {counts.missing > 0 && <StatCard label={t('Missing songs')} value={number(counts.missing)} hint={t('Kept with their plays in case the files return')} />}
      </div>

      <section className="stats-panel">
        <Text text={t('Library scan')} variant="song" />
        <p className="admin-text" aria-live="polite">
          {scanning ? t('Looking for new, changed and missing files…') : describeScan(lastScan)}
        </p>
        <div className="admin-actions">
          <Button text={scanning ? t('Scanning…') : t('Scan now')} variant="primary" disabled={scanning} onClick={handleScan} />
          <Button text={t('Show changes in the app')} icon="refresh" disabled={scanning} onClick={clearStoredData} />
        </div>
        {scanError && <p className="admin-status is-error">{scanError}</p>}
      </section>

      {!scanning && lastScan?.failed > 0 && (
        <section className="stats-panel">
          <Text text={plural(lastScan.failed, "{count} song couldn't be read", "{count} songs couldn't be read")} variant="song" />
          <p className="admin-text">{t("These files are damaged or aren't really audio, so they were left out.")}</p>
          <ul className="admin-files">
            {lastScan.failedFiles.map((path) => (
              <li key={path}>{path}</li>
            ))}
          </ul>
          {lastScan.failed > lastScan.failedFiles.length && (
            <p className="admin-text">{t('And {count} more, listed in the server log.', { count: lastScan.failed - lastScan.failedFiles.length })}</p>
          )}
        </section>
      )}

      {!scanning && lastScan?.ignoredVideos > 0 && (
        <section className="stats-panel">
          <Text text={plural(lastScan.ignoredVideos, '{count} video skipped', '{count} videos skipped')} variant="song" />
          <p className="admin-text">{t('Only .mp4 videos can be played. Convert the others to include them.')}</p>
        </section>
      )}

      <ArtistLookupSetting />

      <LibraryTotals scannedAt={lastScan?.finishedAt} />
    </div>
  );
}

export default LibraryScanPanel;
