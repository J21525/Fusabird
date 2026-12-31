import OptionsMenu from './OptionsMenu.jsx';
import MediaActions from './MediaActions.jsx';
import { useFavorites } from '../../hooks/useFavorites.js';
import { mapSongToTrack } from '../../utils/mappers.js';

// Mounted only while the menu is open, so rows don't follow every change of the player
function SongActions({ song, onRemove, onClose }) {
  const { isFavorite, toggleFavorite } = useFavorites();
  return (
    <MediaActions
      name={song.title}
      isSingle
      loadTracks={async () => [mapSongToTrack(song)]}
      favorite={{ isOn: isFavorite(song), toggle: (icon) => toggleFavorite(song, icon) }}
      links={[
        song.albumId && { icon: 'album', label: 'Go to album', to: `/album/${song.albumId}` },
        song.artistId && { icon: 'artist', label: 'Go to artist', to: `/artist/${song.artistId}` },
      ].filter(Boolean)}
      removal={onRemove && { icon: 'close', label: 'Remove from this playlist', run: (button) => onRemove(button.closest('li')) }}
      onClose={onClose}
    />
  );
}

// onRemove(row): only in a playlist
function SongMenu({ song, onRemove }) {
  return (
    <OptionsMenu label={`Options for ${song.title}`} size={20}>
      {(close) => <SongActions song={song} onRemove={onRemove} onClose={close} />}
    </OptionsMenu>
  );
}

export default SongMenu;
