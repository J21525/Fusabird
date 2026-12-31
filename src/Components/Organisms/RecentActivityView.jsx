import { useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import ActivityList from '../Molecules/ActivityList.jsx';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import TabPanel from '../Molecules/TabPanel.jsx';
import StatCard from '../Molecules/StatCard.jsx';
import StatsSkeleton from '../Molecules/StatsSkeleton.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { loadActivity } from '../../services/activityService.js';
import { getCoverArtUrl } from '../../services/subsonicClient.js';
import { mapSongToTrack } from '../../utils/mappers.js';
import '../Organisms/StatsView.css';

const TABS = [
  { value: 'songs', label: 'Songs' },
  { value: 'artists', label: 'Artists' },
  { value: 'playlists', label: 'Playlists' },
];

// What was played last, by songs, artists and playlists
function RecentActivityView() {
  const [tab, setTab] = useState('songs');
  const { playQueue } = usePlayer();
  const { data, isLoading, error } = useRemoteData(loadActivity, null);

  if (isLoading) return <StatsSkeleton />;
  if (error || !data) return <Text text="Your activity couldn't be loaded." />;

  const songItems = data.songs.map((item, index, all) => ({
    key: item.song.id,
    ts: item.ts,
    title: item.song.title,
    subtitle: `${item.song.artist} · ${item.song.album}`,
    cover: getCoverArtUrl(`al-${item.song.albumId}`, 100),
    meta: item.plays > 1 ? `${item.plays} plays` : undefined,
    onPlay: () => playQueue(all.map((entry) => mapSongToTrack(entry.song)), index),
  }));

  const artistItems = data.artists.map((artist) => ({
    key: artist.id ?? artist.name,
    ts: artist.ts,
    title: artist.name,
    subtitle: `${artist.songs} ${artist.songs === 1 ? 'song' : 'songs'} played recently`,
    cover: artist.id ? getCoverArtUrl(`ar-${artist.id}`, 100) : '',
    round: true,
    to: artist.id ? `/artist/${artist.id}` : undefined,
    meta: `${artist.plays} plays`,
  }));

  const playlistItems = data.playlists.map((playlist) => ({
    key: playlist.id,
    ts: playlist.ts,
    title: playlist.name || 'Playlist',
    cover: getCoverArtUrl(`pl-${playlist.id}`, 100),
    to: `/playlist/${playlist.id}`,
    meta: `${playlist.plays} ${playlist.plays === 1 ? 'play' : 'plays'}`,
  }));

  return (
    <div className="stats-view">
      <div className="stats-grid">
        <StatCard label="Plays today" value={data.counts.today} />
        <StatCard label="Last 7 days" value={data.counts.week} />
        <StatCard label="Last 30 days" value={data.counts.month} hint="Logged by this app" />
      </div>

      <SegmentedControl label="Activity type" options={TABS} value={tab} onChange={setTab} />

      <TabPanel value={tab} options={TABS}>
        {tab === 'songs' && <ActivityList items={songItems} emptyText="No songs played yet." />}
        {tab === 'artists' && <ActivityList items={artistItems} emptyText="No artists played yet." />}
        {tab === 'playlists' && (
          <ActivityList items={playlistItems} emptyText="Play a playlist from this app and it will show up here." />
        )}
      </TabPanel>
    </div>
  );
}

export default RecentActivityView;
