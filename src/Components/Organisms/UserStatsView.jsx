import Text from '../Atoms/generalText.jsx';
import StatCard from '../Molecules/StatCard.jsx';
import BarList from '../Molecules/BarList.jsx';
import RankedList from '../Molecules/RankedList.jsx';
import StatsSkeleton from '../Molecules/StatsSkeleton.jsx';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { loadUserStats } from '../../services/statsService.js';
import { getCoverArtUrl } from '../../services/subsonicClient.js';
import { decadeLabel } from '../../config/mixCatalog.js';
import { formatDuration } from '../../utils/statsAggregation.js';
import '../Organisms/StatsView.css';

const number = (value) => value.toLocaleString('en');

// Statistics for the current account, as counted by the server
function UserStatsView() {
  const { data: stats, isLoading, error } = useRemoteData(loadUserStats, null);

  if (isLoading) return <StatsSkeleton />;
  if (error || !stats) return <Text text="Your statistics couldn't be loaded." />;
  if (stats.totalPlays === 0) {
    return <Text text="There are no plays on your account yet. Listen to something and check back." />;
  }

  return (
    <div className="stats-view">
      <div className="stats-grid">
        <StatCard label="Plays" value={number(stats.totalPlays)} />
        <StatCard label="Listening time" value={formatDuration(stats.minutes)} hint="Estimated: plays × duration" />
        <StatCard label="Unique songs" value={number(stats.uniqueSongs)} />
        <StatCard label="Unique artists" value={number(stats.uniqueArtists)} />
        <StatCard label="Favorites" value={number(stats.starredCount)} />
        <StatCard label="Playlists" value={number(stats.playlistCount)} />
      </div>

      <div className="stats-columns">
        <section className="stats-panel">
          <Text text="Most played songs" variant="song" />
          <RankedList
            items={stats.topSongs.map((song) => ({
              key: song.id,
              title: song.title,
              subtitle: song.artist,
              cover: getCoverArtUrl(`al-${song.albumId}`, 100),
              valueLabel: `${number(song.plays)} plays`,
            }))}
          />
        </section>

        <section className="stats-panel">
          <Text text="Most played artists" variant="song" />
          <RankedList
            items={stats.topArtists.map((artist) => ({
              key: artist.id ?? artist.name,
              title: artist.name,
              cover: artist.id ? getCoverArtUrl(`ar-${artist.id}`, 100) : '',
              to: artist.id ? `/artist/${artist.id}` : undefined,
              round: true,
              valueLabel: `${number(artist.plays)} plays`,
            }))}
          />
        </section>

        <section className="stats-panel">
          <Text text="Most played albums" variant="song" />
          <RankedList
            items={stats.topAlbums.map((album) => ({
              key: album.id,
              title: album.name,
              subtitle: album.artist,
              cover: getCoverArtUrl(`al-${album.id}`, 100),
              to: `/album/${album.id}`,
              valueLabel: `${number(album.plays)} plays`,
            }))}
          />
        </section>

        <section className="stats-panel">
          <Text text="Your top genres" variant="song" />
          <BarList
            items={stats.topGenres.map((genre) => ({
              key: genre.name,
              label: genre.name,
              value: genre.plays,
              valueLabel: `${number(genre.plays)} · ${formatDuration(Math.round(genre.seconds / 60))}`,
              to: `/genre/${encodeURIComponent(genre.name)}`,
            }))}
          />
        </section>

        <section className="stats-panel">
          <Text text="Your top eras" variant="song" />
          <BarList
            items={stats.topDecades.map((entry) => ({
              key: entry.decade,
              label: decadeLabel(entry.decade),
              value: entry.plays,
            }))}
          />
        </section>
      </div>

      <p className="stats-note">
        These figures come from the server's play counts for your account. The server also keeps the date of each
        play, from all your devices ({number(stats.trackedPlays)} available here), which is what makes a Wrapped by
        date possible.
      </p>
    </div>
  );
}

export default UserStatsView;
