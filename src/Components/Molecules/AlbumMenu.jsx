import OptionsMenu from './OptionsMenu.jsx';
import MediaActions from './MediaActions.jsx';
import { useFavorites } from '../../hooks/useFavorites.js';
import { getAlbumTracks } from '../../services/musicService.js';
import { mapSongToTrack } from '../../utils/mappers.js';

// Mounted only while the menu is open
function AlbumActions({ album, onClose }) {
  const { isAlbumFavorite, toggleAlbumFavorite } = useFavorites();
  return (
    <MediaActions
      name={album.name}
      loadTracks={async () => (await getAlbumTracks(album.id)).map(mapSongToTrack)}
      favorite={{ isOn: isAlbumFavorite(album), toggle: (icon) => toggleAlbumFavorite(album, icon) }}
      links={[
        { icon: 'album', label: 'Go to album', to: `/album/${album.id}` },
        album.artistId && { icon: 'artist', label: 'Go to artist', to: `/artist/${album.artistId}` },
      ].filter(Boolean)}
      onClose={onClose}
    />
  );
}

// album: { id, name, artistId, starred }
function AlbumMenu({ album }) {
  return (
    <OptionsMenu label={`Options for ${album.name}`}>
      {(close) => <AlbumActions album={album} onClose={close} />}
    </OptionsMenu>
  );
}

export default AlbumMenu;
