import { useState } from 'react';
import ActivityList from '../Molecules/ActivityList.jsx';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import TabPanel from '../Molecules/TabPanel.jsx';
import EmptyState from '../Molecules/EmptyState.jsx';
import StatCard from '../Molecules/StatCard.jsx';
import StatsSkeleton from '../Molecules/StatsSkeleton.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { useArtistPhoto } from '../../hooks/useArtistPhoto.js';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { loadActivity } from '../../services/activityService.js';
import { getCoverArtUrl } from '../../services/subsonicClient.js';
import { mapSongToTrack } from '../../utils/mappers.js';
import { localized, plural, t } from '../../i18n/index.js';
import '../Organisms/StatsView.css';

const TABS = localized(() => [
  { value: 'songs', label: t('Songs') },
  { value: 'artists', label: t('Artists') },
  { value: 'playlists', label: t('Playlists') },
]);

// What was played last, by songs, artists and playlists
function RecentActivityView() {
  const [tab, setTab] = useState('songs');
  const { playQueue } = usePlayer();
  const artistPhoto = useArtistPhoto();
  const { data, isLoading, error } = useRemoteData(loadActivity, null);

  if (isLoading) return <StatsSkeleton />;
  if (error || !data) return <EmptyState message={t("Your activity couldn't be loaded.")} mood="offline" />;

  const songItems = data.songs.map((item, index, all) => ({
    key: item.song.id,
    ts: item.ts,
    title: item.song.title,
    subtitle: `${item.song.artist} · ${item.song.album}`,
    cover: getCoverArtUrl(`al-${item.song.albumId}`, 100),
    meta: item.plays > 1 ? plural(item.plays, '{count} play', '{count} plays') : undefined,
    onPlay: () => playQueue(all.map((entry) => mapSongToTrack(entry.song)), index),
  }));

  const artistItems = data.artists.map((artist) => ({
    key: artist.id ?? artist.name,
    ts: artist.ts,
    title: artist.name,
    subtitle: plural(artist.songs, '{count} song played recently', '{count} songs played recently'),
    cover: artistPhoto(artist.id, 100),
    round: true,
    to: artist.id ? `/artist/${artist.id}` : undefined,
    meta: plural(artist.plays, '{count} play', '{count} plays'),
  }));

  const playlistItems = data.playlists.map((playlist) => ({
    key: playlist.id,
    ts: playlist.ts,
    title: playlist.name || t('Playlist'),
    cover: getCoverArtUrl(`pl-${playlist.id}`, 100),
    to: `/playlist/${playlist.id}`,
    meta: plural(playlist.plays, '{count} play', '{count} plays'),
  }));

  return (
    <div className="stats-view">
      <div className="stats-grid">
        <StatCard label={t('Plays today')} value={data.counts.today} />
        <StatCard label={t('Last 7 days')} value={data.counts.week} />
        <StatCard label={t('Last 30 days')} value={data.counts.month} hint={t('Logged by this app')} />
      </div>

      <SegmentedControl label={t('Activity type')} options={TABS} value={tab} onChange={setTab} />

      <TabPanel value={tab} options={TABS}>
        {tab === 'songs' && <ActivityList items={songItems} emptyText={t('No songs played yet.')} />}
        {tab === 'artists' && <ActivityList items={artistItems} emptyText={t('No artists played yet.')} />}
        {tab === 'playlists' && (
          <ActivityList items={playlistItems} emptyText={t('Play a playlist from this app and it will show up here.')} />
        )}
      </TabPanel>
    </div>
  );
}

export default RecentActivityView;
