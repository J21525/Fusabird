import Text from '../Atoms/generalText.jsx';
import StatCard from '../Molecules/StatCard.jsx';
import ExpandingPanel from '../Molecules/ExpandingPanel.jsx';
import BarList from '../Molecules/BarList.jsx';
import StatsSkeleton from '../Molecules/StatsSkeleton.jsx';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { loadLibraryStats } from '../../services/statsService.js';
import { decadeLabel } from '../../config/mixCatalog.js';
import { formatDuration } from '../../utils/statsAggregation.js';
import '../Organisms/StatsView.css';

const number = (value) => value.toLocaleString('en');

// Library-wide statistics (not user specific)
function LibraryStatsView() {
  const { data: stats, isLoading, error } = useRemoteData(loadLibraryStats, null);

  if (isLoading) return <StatsSkeleton />;
  if (error || !stats) return <Text text="The library statistics couldn't be loaded." />;

  const years = stats.oldestYear ? `${stats.oldestYear} – ${stats.newestYear}` : '—';

  return (
    <div className="stats-view">
      <div className="stats-grid">
        <StatCard label="Songs" value={number(stats.totalSongs)} />
        <StatCard label="Albums" value={number(stats.totalAlbums)} />
        <StatCard label="Artists" value={number(stats.totalArtists)} />
        <StatCard label="Genres" value={number(stats.totalGenres)} />
        <StatCard label="Total duration" value={formatDuration(stats.totalMinutes)} />
        <StatCard label="Release years" value={years} />
      </div>

      <div className="stats-columns">
        <ExpandingPanel
          title="Genres with the most songs"
          items={stats.topGenres.map((genre) => ({
            key: genre.name,
            label: genre.name,
            value: genre.songs,
            valueLabel: `${number(genre.songs)} songs`,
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
            valueLabel: `${number(artist.songs)} songs · ${artist.albums} albums`,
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
            valueLabel: `${number(entry.songs)} songs`,
          }))}
        >
          {(items) => <BarList items={items} />}
        </ExpandingPanel>
      </div>
    </div>
  );
}

export default LibraryStatsView;
