import { useQuery } from '@tanstack/react-query';
import Text from '../Atoms/generalText.jsx';
import StatCard from '../Molecules/StatCard.jsx';
import ExpandingPanel from '../Molecules/ExpandingPanel.jsx';
import BarList from '../Molecules/BarList.jsx';
import StatsSkeleton from '../Molecules/StatsSkeleton.jsx';
import { getLibraryTotals } from '../../services/adminService.js';
import { decadeLabel } from '../../config/mixCatalog.js';
import { formatDuration } from '../../utils/statsAggregation.js';
import { locale, plural, t } from '../../i18n/index.js';
import '../Organisms/StatsView.css';

const number = (value) => value.toLocaleString(locale);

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
        <StatCard label={t('Artists')} value={number(stats.artists)} />
        <StatCard label={t('Genres')} value={number(stats.genres)} />
        <StatCard label={t('Total duration')} value={formatDuration(stats.minutes)} />
        <StatCard label={t('Release years')} value={years} />
      </div>

      <div className="stats-columns">
        <ExpandingPanel
          title={t('Genres with the most songs')}
          items={stats.topGenres.map((genre) => ({
            key: genre.name,
            label: genre.name,
            value: genre.songs,
            valueLabel: plural(genre.songs, '{count} song', '{count} songs'),
            to: `/genre/${encodeURIComponent(genre.name)}`,
          }))}
        >
          {(items) => <BarList items={items} />}
        </ExpandingPanel>

        <ExpandingPanel
          title={t('Artists with the most songs')}
          items={stats.topArtists.map((artist) => ({
            key: artist.id ?? artist.name,
            label: artist.name,
            value: artist.songs,
            valueLabel: `${plural(artist.songs, '{count} song', '{count} songs')} · ${plural(artist.albums, '{count} album', '{count} albums')}`,
            to: artist.id ? `/artist/${artist.id}` : undefined,
          }))}
        >
          {(items) => <BarList items={items} />}
        </ExpandingPanel>

        <ExpandingPanel
          title={t('Songs by decade')}
          items={stats.decades.map((entry) => ({
            key: entry.decade,
            label: decadeLabel(entry.decade),
            value: entry.songs,
            valueLabel: plural(entry.songs, '{count} song', '{count} songs'),
          }))}
        >
          {(items) => <BarList items={items} />}
        </ExpandingPanel>
      </div>
    </div>
  );
}

export default LibraryTotals;
