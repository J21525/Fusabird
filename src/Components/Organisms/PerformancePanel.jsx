import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Button from '../Atoms/generalbutton.jsx';
import Text from '../Atoms/generalText.jsx';
import Toggle from '../Atoms/generalToggle.jsx';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import StatCard from '../Molecules/StatCard.jsx';
import { getPerformance, runMaintenance, updatePerformance } from '../../services/adminService.js';
import { formatBytes } from '../../utils/formatTime.js';
import { localized, plural, t } from '../../i18n/index.js';
import '../Organisms/StatsView.css';
import '../Organisms/AdminPanels.css';

const QUERY_KEY = ['admin', 'performance'];
const REFRESH_MS = 10_000;

const CONVERSION_OPTIONS = [1, 2, 4].map((value) => ({ value, label: String(value) }));
const CACHE_OPTIONS = [1, 2, 4, 8, 16].map((value) => ({ value, label: `${value} GB` }));
const describeMinutes = (minutes) => {
  if (minutes === 0) return t('only at startup');
  if (minutes % 60 !== 0) return t('every {count} min', { count: minutes });
  return plural(minutes / 60, 'every hour', 'every {count} hours');
};
const SCAN_OPTIONS = localized(() => [
  { value: null, label: t('Default') },
  { value: 15, label: '15 min' },
  { value: 60, label: '1 h' },
  { value: 360, label: '6 h' },
  { value: 1440, label: '24 h' },
  { value: 0, label: t('At startup') },
]);

const ACTIONS = localized(() => [
  { id: 'clear-conversions', button: t('Delete converted songs'), done: t('Converted songs deleted.') },
  { id: 'clear-covers', button: t('Delete resized covers'), done: t('Resized covers deleted.') },
  { id: 'optimize', button: t('Optimize database'), done: t('Database optimized.') },
]);

const files = ({ files: count }) => plural(count, '{count} file', '{count} files');

// How much of the machine Fusabird may use, what it is using, and maintenance
function PerformancePanel() {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState({ text: '', isError: false });
  const { data, error, isPending } = useQuery({ queryKey: QUERY_KEY, queryFn: getPerformance, staleTime: 0, refetchInterval: busy ? false : REFRESH_MS });

  const run = async (name, request, done = '') => {
    setBusy(name);
    setMessage({ text: '', isError: false });
    try {
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      queryClient.setQueryData(QUERY_KEY, await request());
      setMessage({ text: done, isError: false });
    } catch (caught) {
      setMessage({ text: caught.message, isError: true });
    }
    setBusy(null);
  };
  const change = (changes) => run('settings', () => updatePerformance(changes));

  if (isPending) return <Text text={t('Loading the server status…')} />;
  if (error && !data) return <Text text={error.message} />;

  const { settings, conversions, covers, databaseBytes, memoryBytes, load, cores } = data;

  return (
    <div className="admin-panel">
      <div className="stats-grid">
        {memoryBytes !== null && <StatCard label={t('Memory in use')} value={formatBytes(memoryBytes)} hint={t('Only Fusabird')} />}
        {load !== null && <StatCard label={t('Machine load')} value={`${Math.round((load / cores) * 100)}%`} hint={plural(cores, 'Every program, {count} core', 'Every program, {count} cores')} />}
        <StatCard label={t('Converted songs')} value={formatBytes(conversions.bytes)} hint={files(conversions)} />
        <StatCard label={t('Resized covers')} value={formatBytes(covers.bytes)} hint={files(covers)} />
        <StatCard label={t('Database')} value={formatBytes(databaseBytes)} />
      </div>

      <div>
        <SettingRow title={t('Give way to other services')} description={t('Audio conversions only use the processor time that other programs leave free.')}>
          <Toggle label={t('Give way to other services')} checked={settings.lowPriority} onChange={(lowPriority) => change({ lowPriority })} />
        </SettingRow>
        <SettingRow title={t('Conversions at the same time')} description={t('Each one uses about one core for a few seconds. With fewer, the server stays quieter, but songs may take longer to start when several people listen.')}>
          <SegmentedControl label={t('Conversions at the same time')} options={CONVERSION_OPTIONS} value={settings.conversions} onChange={(value) => change({ conversions: value })} />
        </SettingRow>
        <SettingRow title={t('Space for converted songs')} description={t('Songs already converted are reused. Above this size, the ones not played for the longest time are deleted.')}>
          <SegmentedControl label={t('Space for converted songs')} options={CACHE_OPTIONS} value={settings.cacheGb} onChange={(value) => change({ cacheGb: value })} />
        </SettingRow>
        <SettingRow title={t('Automatic library scan')} description={t('How often the server looks for new files. Default: {interval}, from docker-compose.yml.', { interval: describeMinutes(data.defaultScanMinutes) })}>
          <SegmentedControl label={t('Automatic library scan')} options={SCAN_OPTIONS} value={settings.scanMinutes} onChange={(value) => change({ scanMinutes: value })} />
        </SettingRow>
      </div>

      <section className="stats-panel">
        <Text text={t('Maintenance')} variant="song" />
        <p className="admin-text">
          {t('Your music, videos and accounts are never touched. Converted songs and covers are created again when they are needed. Optimizing the database can pause the app for a few seconds.')}
        </p>
        <div className="admin-actions">
          {ACTIONS.map(({ id, button, done }) => (
            <Button key={id} text={busy === id ? t('Working…') : button} disabled={busy !== null} onClick={() => run(id, () => runMaintenance(id), done)} />
          ))}
        </div>
        <p className={`admin-status${message.isError ? ' is-error' : ''}`} role="status">{message.text}</p>
      </section>
    </div>
  );
}

export default PerformancePanel;
