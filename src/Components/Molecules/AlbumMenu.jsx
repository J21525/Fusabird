import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import OptionsMenu, { MenuAction } from './OptionsMenu.jsx';
import PlaylistPicker from './PlaylistPicker.jsx';
import { useFavorites } from '../../hooks/useFavorites.js';
import { usePlayer } from '../../hooks/usePlayer.js';
import { getAlbumTracks } from '../../services/musicService.js';
import { mapSongToTrack } from '../../utils/mappers.js';
import { showNotice } from '../../utils/notices.js';

const loadTracks = async (albumId) => (await getAlbumTracks(albumId)).map(mapSongToTrack);

// Mounted only while the menu is open
function AlbumActions({ album, isAlbumPage, onClose }) {
  const navigate = useNavigate();
  const { playShuffled, enqueueNext, enqueueLast } = usePlayer();
  const { isAlbumFavorite, toggleAlbumFavorite } = useFavorites();
  const [isPicking, setIsPicking] = useState(false);
  const isFavorite = isAlbumFavorite(album);

  // The menu closes at once and the songs are requested meanwhile
  const withTracks = async (apply, text) => {
    onClose();
    try {
      apply(await loadTracks(album.id));
      if (text) showNotice(text);
    } catch (error) {
      console.error(error);
      showNotice(`The songs of “${album.name}” couldn't be loaded. Check the connection and try again.`);
    }
  };
  const goTo = (path) => {
    onClose();
    navigate(path);
  };

  return (
    <>
      <MenuAction icon="shuffle" label="Shuffle" onClick={() => withTracks(playShuffled)} />
      <MenuAction icon="queue-next" label="Play next" onClick={() => withTracks(enqueueNext, `“${album.name}” plays next.`)} />
      <MenuAction icon="queue" label="Add to queue" onClick={() => withTracks(enqueueLast, `“${album.name}” is at the end of the queue.`)} />
      <hr className="menu-divider" />
      <MenuAction
        icon={isFavorite ? 'heart' : 'heart-outline'}
        label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        onClick={(event) => toggleAlbumFavorite(album, event.currentTarget.querySelector('.icon'))}
      />
      <MenuAction icon="playlist-add" label="Add to playlist" expanded={isPicking} onClick={() => setIsPicking((open) => !open)} />
      <div className={`menu-more${isPicking ? ' is-open' : ''}`} inert={!isPicking}>
        <div>
          <PlaylistPicker loadSongIds={async () => (await loadTracks(album.id)).map((track) => track.id)} onClose={onClose} />
        </div>
      </div>
      {(album.artistId || !isAlbumPage) && <hr className="menu-divider" />}
      {!isAlbumPage && <MenuAction icon="album" label="Go to album" onClick={() => goTo(`/album/${album.id}`)} />}
      {album.artistId && <MenuAction icon="artist" label="Go to artist" onClick={() => goTo(`/artist/${album.artistId}`)} />}
    </>
  );
}

// album: { id, name, artistId, starred }
function AlbumMenu({ album, isAlbumPage = false }) {
  return (
    <OptionsMenu label={`Options for ${album.name}`}>
      {(close) => <AlbumActions album={album} isAlbumPage={isAlbumPage} onClose={close} />}
    </OptionsMenu>
  );
}

export default AlbumMenu;
