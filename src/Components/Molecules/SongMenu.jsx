import OptionsMenu from './OptionsMenu.jsx';
import MediaActions from './MediaActions.jsx';
import { useFavorites } from '../../hooks/useFavorites.js';
import { mapSongToTrack } from '../../utils/mappers.js';
import { t } from '../../i18n/index.js';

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
        song.albumId && { icon: 'album', label: t('Go to album'), to: `/album/${song.albumId}` },
        song.artistId && { icon: 'artist', label: t('Go to artist'), to: `/artist/${song.artistId}` },
      ].filter(Boolean)}
      removal={onRemove && { icon: 'close', label: t('Remove from this playlist'), run: (button) => onRemove(button.closest('li')) }}
      onClose={onClose}
    />
  );
}

// onRemove(row): only in a playlist
function SongMenu({ song, onRemove }) {
  return (
    <OptionsMenu label={t('Options for {name}', { name: song.title })} size={20}>
      {(close) => <SongActions song={song} onRemove={onRemove} onClose={close} />}
    </OptionsMenu>
  );
}

export default SongMenu;
