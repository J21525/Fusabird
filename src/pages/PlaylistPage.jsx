import { useState } from 'react';
import { useParams } from 'react-router-dom';
import CoverImage from '../Components/Atoms/generalImage.jsx';
import Text from '../Components/Atoms/generalText.jsx';
import DetailHeader from '../Components/Molecules/DetailHeader.jsx';
import PlaylistMenu from '../Components/Molecules/PlaylistMenu.jsx';
import PlaybackActions from '../Components/Molecules/PlaybackActions.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import LoadingView from '../Components/Molecules/LoadingView.jsx';
import TrackList from '../Components/Organisms/TrackList.jsx';
import { recordPlaylistPlay } from '../utils/listeningHistory.js';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { useLibrary } from '../hooks/useLibrary.js';
import { useSongList } from '../hooks/useSongList.js';
import { getPlaylistDetails, insertSongInPlaylist, removeSongFromPlaylist } from '../services/musicService.js';
import { getCoverArtUrl } from '../services/subsonicClient.js';
import { showNotice } from '../utils/notices.js';
import { formatDuration } from '../utils/formatTime.js';
import { plural, t } from '../i18n/index.js';

// The key combines the id and the playlists version, so it refetches after every change
const fetchPlaylist = (key) => getPlaylistDetails(key.split('|')[0]);

function PlaylistPage() {
  const { playlistId } = useParams();
  const { playlistsVersion, notifyPlaylistsChanged } = useLibrary();
  const { data: playlist, isLoading, error } = useRemoteData(fetchPlaylist, `${playlistId}|${playlistsVersion}`);
  const { toTracks, listPropsFor, playAll } = useSongList();
  const [actionError, setActionError] = useState('');

  const songs = playlist?.entry ?? [];

  if (isLoading) return <LoadingView shape="detail" label={t('Loading the playlist')} />;
  if (error || !playlist) return <EmptyState message={t("The playlist couldn't be loaded.")} mood="offline" />;

  const handleRemoveSong = async (song, index) => {
    try {
      await removeSongFromPlaylist(playlistId, index);
      notifyPlaylistsChanged();
      const putBack = async () => {
        try {
          await insertSongInPlaylist(playlistId, song.id, index);
          notifyPlaylistsChanged();
        } catch (err) {
          console.error(err);
          showNotice(t("“{song}” couldn't be put back in “{playlist}”. Add it again from its song list.", { song: song.title, playlist: playlist.name }));
        }
      };
      showNotice(t('“{song}” left “{playlist}”.', { song: song.title, playlist: playlist.name }), { onUndo: putBack });
    } catch (err) {
      console.error(err);
      setActionError(t("The song couldn't be removed."));
    }
  };

  return (
    <section>
      <DetailHeader
        image={
          <CoverImage
            image={getCoverArtUrl(playlist.coverArt ?? `pl-${playlist.id}`, 500)}
            alt={playlist.name}
            variant="large"
            onClick={() => {
              recordPlaylistPlay(playlist);
              playAll(songs);
            }}
          />
        }
        label={t('Playlist')}
        title={playlist.name}
        meta={
          <Text
            text={`${plural(songs.length, '{count} song', '{count} songs')}${playlist.duration ? ` • ${formatDuration(playlist.duration)}` : ''}`}
          />
        }
      >
        <PlaybackActions tracks={toTracks(songs)} />
        <div className="album-options">
          <PlaylistMenu playlist={playlist} />
        </div>
      </DetailHeader>

      {actionError && <EmptyState message={actionError} />}

      <TrackList
        songs={songs}
        lead="cover"
        showAlbum
        onRemove={handleRemoveSong}
        emptyMessage={t('This playlist is empty. Use the “Add to playlist” button on any song.')}
        {...listPropsFor(songs)}
      />
    </section>
  );
}

export default PlaylistPage;
