import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import CoverImage from '../Components/Atoms/generalImage.jsx';
import Text from '../Components/Atoms/generalText.jsx';
import Button from '../Components/Atoms/generalbutton.jsx';
import DetailHeader from '../Components/Molecules/DetailHeader.jsx';
import PlaybackActions from '../Components/Molecules/PlaybackActions.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import LoadingView from '../Components/Molecules/LoadingView.jsx';
import TrackList from '../Components/Organisms/TrackList.jsx';
import { recordPlaylistPlay } from '../utils/listeningHistory.js';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { useLibrary } from '../hooks/useLibrary.js';
import { useSongList } from '../hooks/useSongList.js';
import { deletePlaylist, getPlaylistDetails, insertSongInPlaylist, removeSongFromPlaylist } from '../services/musicService.js';
import { getCoverArtUrl } from '../services/subsonicClient.js';
import { burst } from '../utils/particles.js';
import { showNotice } from '../utils/notices.js';
import { formatDuration } from '../utils/formatTime.js';

// The key combines the id and the playlists version, so it refetches after every change
const fetchPlaylist = (key) => getPlaylistDetails(key.split('|')[0]);

function PlaylistPage() {
  const { playlistId } = useParams();
  const navigate = useNavigate();
  const { playlistsVersion, notifyPlaylistsChanged } = useLibrary();
  const { data: playlist, isLoading, error } = useRemoteData(fetchPlaylist, `${playlistId}|${playlistsVersion}`);
  const { toTracks, listPropsFor, playAll } = useSongList();
  const [actionError, setActionError] = useState('');

  const songs = playlist?.entry ?? [];

  if (isLoading) return <LoadingView shape="detail" label="Loading the playlist" />;
  if (error || !playlist) return <EmptyState message="The playlist couldn't be loaded." mood="offline" />;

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
          showNotice(`“${song.title}” couldn't be put back in “${playlist.name}”. Add it again from its song list.`);
        }
      };
      showNotice(`“${song.title}” left “${playlist.name}”.`, { onUndo: putBack });
    } catch (err) {
      console.error(err);
      setActionError("The song couldn't be removed.");
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete the playlist "${playlist.name}"? This can't be undone.`)) return;
    try {
      await deletePlaylist(playlistId);
      burst(document.querySelector('.detail-header'), 'remove');
      notifyPlaylistsChanged();
      navigate('/playlists');
    } catch (err) {
      console.error(err);
      setActionError("The playlist couldn't be deleted.");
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
        label="Playlist"
        title={playlist.name}
        meta={
          <Text
            text={`${songs.length} songs${playlist.duration ? ` • ${formatDuration(playlist.duration)}` : ''}`}
          />
        }
      >
        <PlaybackActions tracks={toTracks(songs)} />
        <Button text="Delete playlist" variant="secondary" icon="trash" onClick={handleDelete} />
      </DetailHeader>

      {actionError && <EmptyState message={actionError} />}

      <TrackList
        songs={songs}
        lead="cover"
        showAlbum
        onRemove={handleRemoveSong}
        emptyMessage="This playlist is empty. Use the “Add to playlist” button on any song."
        {...listPropsFor(songs)}
      />
    </section>
  );
}

export default PlaylistPage;
