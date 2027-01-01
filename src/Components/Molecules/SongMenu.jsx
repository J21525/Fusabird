import OptionsMenu from './OptionsMenu.jsx';
import MediaActions from './MediaActions.jsx';
import MoveToPosition from './MoveToPosition.jsx';
import { useFavorites } from '../../hooks/useFavorites.js';
import { mapSongToTrack } from '../../utils/mappers.js';
import { t } from '../../i18n/index.js';

// Mounted only while the menu is open, so rows don't follow every change of the player
function SongActions({ song, place, onRemove, onClose }) {
  const { isFavorite, toggleFavorite } = useFavorites();
  return (
    <MediaActions
      name={song.title}
      isSingle
      loadTracks={async () => [mapSongToTrack(song)]}
      favorite={{ isOn: isFavorite(song), toggle: (icon) => toggleFavorite(song, icon) }}
      links={[
        song.albumId && { icon: 'album', label: t('Go to album'), to: `/album/${song.albumId}` },
        song.artistId && { icon: 'artist', label: t('Go to artist'), to: `/artist/${song.artistId}` },
      ].filter(Boolean)}
      extra={place && <MoveToPosition {...place} onClose={onClose} />}
      removal={onRemove && { icon: 'close', label: t('Remove from this playlist'), run: (button) => onRemove(button.closest('li')) }}
      onClose={onClose}
    />
  );
}

// Only in a playlist: place, { position, count, onMove(position) }, and onRemove(row)
function SongMenu({ song, place, onRemove }) {
  return (
    <OptionsMenu label={t('Options for {name}', { name: song.title })} size={20}>
      {(close) => <SongActions song={song} place={place} onRemove={onRemove} onClose={close} />}
    </OptionsMenu>
  );
}

export default SongMenu;
