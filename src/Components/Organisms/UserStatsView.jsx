import EmptyState from '../Molecules/EmptyState.jsx';
import StatCard from '../Molecules/StatCard.jsx';
import ExpandingPanel from '../Molecules/ExpandingPanel.jsx';
import BarList from '../Molecules/BarList.jsx';
import RankedList from '../Molecules/RankedList.jsx';
import StatsSkeleton from '../Molecules/StatsSkeleton.jsx';
import { useArtistPhoto } from '../../hooks/useArtistPhoto.js';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { loadUserStats } from '../../services/statsService.js';
import { getCoverArtUrl } from '../../services/subsonicClient.js';
import { decadeLabel } from '../../config/mixCatalog.js';
import { formatDuration } from '../../utils/statsAggregation.js';
import { locale, plural, t } from '../../i18n/index.js';
import '../Organisms/StatsView.css';

const number = (value) => value.toLocaleString(locale);

// Statistics for the current account, as counted by the server
function UserStatsView() {
  const artistPhoto = useArtistPhoto();
  const { data: stats, isLoading, error } = useRemoteData(loadUserStats, null);

  if (isLoading) return <StatsSkeleton />;
  if (error || !stats) return <EmptyState message={t("Your statistics couldn't be loaded.")} mood="offline" />;
  if (stats.totalPlays === 0) {
    return <EmptyState message={t('There are no plays on your account yet. Listen to something and check back.')} mood="sleeping" />;
  }

  return (
    <div className="stats-view">
      <div className="stats-grid">
        <StatCard label={t('Plays')} value={number(stats.totalPlays)} />
        <StatCard label={t('Listening time')} value={formatDuration(stats.minutes)} hint={t('Estimated: plays × duration')} />
        <StatCard label={t('Unique songs')} value={number(stats.uniqueSongs)} />
        <StatCard label={t('Unique artists')} value={number(stats.uniqueArtists)} />
        <StatCard label={t('Favorites')} value={number(stats.starredCount)} />
        <StatCard label={t('Playlists')} value={number(stats.playlistCount)} />
      </div>

      <div className="stats-columns">
        <ExpandingPanel
          title={t('Most played songs')}
          items={stats.topSongs.map((song) => ({
            key: song.id,
            title: song.title,
            subtitle: song.artist,
            cover: getCoverArtUrl(`al-${song.albumId}`, 100),
            valueLabel: plural(song.plays, '{count} play', '{count} plays'),
          }))}
        >
          {(items) => <RankedList items={items} />}
        </ExpandingPanel>

        <ExpandingPanel
          title={t('Most played artists')}
          items={stats.topArtists.map((artist) => ({
            key: artist.id ?? artist.name,
            title: artist.name,
            cover: artistPhoto(artist.id, 100),
            to: artist.id ? `/artist/${artist.id}` : undefined,
            round: true,
            valueLabel: plural(artist.plays, '{count} play', '{count} plays'),
          }))}
        >
          {(items) => <RankedList items={items} />}
        </ExpandingPanel>

        <ExpandingPanel
          title={t('Most played albums')}
          items={stats.topAlbums.map((album) => ({
            key: album.id,
            title: album.name,
            subtitle: album.artist,
            cover: getCoverArtUrl(`al-${album.id}`, 100),
            to: `/album/${album.id}`,
            valueLabel: plural(album.plays, '{count} play', '{count} plays'),
          }))}
        >
          {(items) => <RankedList items={items} />}
        </ExpandingPanel>

        <ExpandingPanel
          title={t('Your top genres')}
          items={stats.topGenres.map((genre) => ({
            key: genre.name,
            label: genre.name,
            value: genre.plays,
            valueLabel: `${number(genre.plays)} · ${formatDuration(Math.round(genre.seconds / 60))}`,
            to: `/genre/${encodeURIComponent(genre.name)}`,
          }))}
        >
          {(items) => <BarList items={items} />}
        </ExpandingPanel>

        <ExpandingPanel
          title={t('Your top eras')}
          items={stats.topDecades.map((entry) => ({
            key: entry.decade,
            label: decadeLabel(entry.decade),
            value: entry.plays,
          }))}
        >
          {(items) => <BarList items={items} />}
        </ExpandingPanel>
      </div>

      <p className="stats-note">
        {t("These figures come from the server's play counts for your account. The server also keeps the date of each play, from all your devices ({count} available here), which is what makes a Wrapped by date possible.", { count: stats.trackedPlays })}
      </p>
    </div>
  );
}

export default UserStatsView;
