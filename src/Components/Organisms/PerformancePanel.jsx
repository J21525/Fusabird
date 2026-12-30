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
import '../Organisms/StatsView.css';
import '../Organisms/AdminPanels.css';

const QUERY_KEY = ['admin', 'performance'];
const REFRESH_MS = 10_000;

const CONVERSION_OPTIONS = [1, 2, 4].map((value) => ({ value, label: String(value) }));
const CACHE_OPTIONS = [1, 2, 4, 8, 16].map((value) => ({ value, label: `${value} GB` }));
const describeMinutes = (minutes) => {
  if (minutes === 0) return 'only at startup';
  if (minutes % 60 !== 0) return `every ${minutes} min`;
  return minutes === 60 ? 'every hour' : `every ${minutes / 60} hours`;
};
const SCAN_OPTIONS = [
  { value: null, label: 'Default' },
  { value: 15, label: '15 min' },
  { value: 60, label: '1 h' },
  { value: 360, label: '6 h' },
  { value: 1440, label: '24 h' },
  { value: 0, label: 'At startup' },
];

const ACTIONS = [
  { id: 'clear-conversions', button: 'Delete converted songs', done: 'Converted songs deleted.' },
  { id: 'clear-covers', button: 'Delete resized covers', done: 'Resized covers deleted.' },
  { id: 'optimize', button: 'Optimize database', done: 'Database optimized.' },
];

const files = ({ files: count }) => `${count.toLocaleString('en')} file${count === 1 ? '' : 's'}`;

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

  if (isPending) return <Text text="Loading the server status…" />;
  if (error && !data) return <Text text={error.message} />;

  const { settings, conversions, covers, databaseBytes, memoryBytes, load, cores } = data;

  return (
    <div className="admin-panel">
      <div className="stats-grid">
        {memoryBytes !== null && <StatCard label="Memory in use" value={formatBytes(memoryBytes)} hint="Only Fusabird" />}
        {load !== null && <StatCard label="Machine load" value={`${Math.round((load / cores) * 100)}%`} hint={`Every program, ${cores} core${cores === 1 ? '' : 's'}`} />}
        <StatCard label="Converted songs" value={formatBytes(conversions.bytes)} hint={files(conversions)} />
        <StatCard label="Resized covers" value={formatBytes(covers.bytes)} hint={files(covers)} />
        <StatCard label="Database" value={formatBytes(databaseBytes)} />
      </div>

      <div>
        <SettingRow title="Give way to other services" description="Audio conversions only use the processor time that other programs leave free.">
          <Toggle label="Give way to other services" checked={settings.lowPriority} onChange={(lowPriority) => change({ lowPriority })} />
        </SettingRow>
        <SettingRow title="Conversions at the same time" description="Each one uses about one core for a few seconds. With fewer, the server stays quieter, but songs may take longer to start when several people listen.">
          <SegmentedControl label="Conversions at the same time" options={CONVERSION_OPTIONS} value={settings.conversions} onChange={(value) => change({ conversions: value })} />
        </SettingRow>
        <SettingRow title="Space for converted songs" description="Songs already converted are reused. Above this size, the ones not played for the longest time are deleted.">
          <SegmentedControl label="Space for converted songs" options={CACHE_OPTIONS} value={settings.cacheGb} onChange={(value) => change({ cacheGb: value })} />
        </SettingRow>
        <SettingRow title="Automatic library scan" description={`How often the server looks for new files. Default: ${describeMinutes(data.defaultScanMinutes)}, from docker-compose.yml.`}>
          <SegmentedControl label="Automatic library scan" options={SCAN_OPTIONS} value={settings.scanMinutes} onChange={(value) => change({ scanMinutes: value })} />
        </SettingRow>
      </div>

      <section className="stats-panel">
        <Text text="Maintenance" variant="song" />
        <p className="admin-text">
          Your music, videos and accounts are never touched. Converted songs and covers are created again when they are needed. Optimizing the database can pause the app for a few seconds.
        </p>
        <div className="admin-actions">
          {ACTIONS.map(({ id, button, done }) => (
            <Button key={id} text={busy === id ? 'Working…' : button} disabled={busy !== null} onClick={() => run(id, () => runMaintenance(id), done)} />
          ))}
        </div>
        <p className={`admin-status${message.isError ? ' is-error' : ''}`} role="status">{message.text}</p>
      </section>
    </div>
  );
}

export default PerformancePanel;
