import { useQuery } from '@tanstack/react-query';
import Text from '../Atoms/generalText.jsx';
import StatCard from '../Molecules/StatCard.jsx';
import ExpandingPanel from '../Molecules/ExpandingPanel.jsx';
import BarList from '../Molecules/BarList.jsx';
import StatsSkeleton from '../Molecules/StatsSkeleton.jsx';
import { getLibraryTotals } from '../../services/adminService.js';
import { decadeLabel } from '../../config/mixCatalog.js';
import { formatDuration } from '../../utils/statsAggregation.js';
import '../Organisms/StatsView.css';

const number = (value) => value.toLocaleString('en');
const plural = (count, word) => `${number(count)} ${word}${count === 1 ? '' : 's'}`;

// Figures of the whole library. scannedAt: when the last scan finished, to count again after each one
function LibraryTotals({ scannedAt }) {
  const { data: stats, isPending, error } = useQuery({
    queryKey: ['admin', 'library-totals', scannedAt ?? null],
    queryFn: getLibraryTotals,
    staleTime: 0,
  });

  if (isPending) return <StatsSkeleton />;
  if (!stats) return <Text text={error.message} />;

  const years = stats.oldestYear ? `${stats.oldestYear}–${stats.newestYear}` : '—';

  return (
    <div className="stats-view">
      <div className="stats-grid">
        <StatCard label="Artists" value={number(stats.artists)} />
        <StatCard label="Genres" value={number(stats.genres)} />
        <StatCard label="Total duration" value={formatDuration(stats.minutes)} />
        <StatCard label="Release years" value={years} />
      </div>

      <div className="stats-columns">
        <ExpandingPanel
          title="Genres with the most songs"
          items={stats.topGenres.map((genre) => ({
            key: genre.name,
            label: genre.name,
            value: genre.songs,
            valueLabel: plural(genre.songs, 'song'),
            to: `/genre/${encodeURIComponent(genre.name)}`,
          }))}
        >
          {(items) => <BarList items={items} />}
        </ExpandingPanel>

        <ExpandingPanel
          title="Artists with the most songs"
          items={stats.topArtists.map((artist) => ({
            key: artist.id ?? artist.name,
            label: artist.name,
            value: artist.songs,
            valueLabel: `${plural(artist.songs, 'song')} · ${plural(artist.albums, 'album')}`,
            to: artist.id ? `/artist/${artist.id}` : undefined,
          }))}
        >
          {(items) => <BarList items={items} />}
        </ExpandingPanel>

        <ExpandingPanel
          title="Songs by decade"
          items={stats.decades.map((entry) => ({
            key: entry.decade,
            label: decadeLabel(entry.decade),
            value: entry.songs,
            valueLabel: plural(entry.songs, 'song'),
          }))}
        >
          {(items) => <BarList items={items} />}
        </ExpandingPanel>
      </div>
    </div>
  );
}

export default LibraryTotals;
