import OptionsMenu from './OptionsMenu.jsx';
import MediaActions from './MediaActions.jsx';
import { useFavorites } from '../../hooks/useFavorites.js';
import { getArtistTracks } from '../../services/musicService.js';
import { mapSongToTrack } from '../../utils/mappers.js';
import { t } from '../../i18n/index.js';

// Mounted only while the menu is open
function ArtistActions({ artist, onClose }) {
  const { isArtistFavorite, toggleArtistFavorite } = useFavorites();
  return (
    <MediaActions
      name={artist.name}
      loadTracks={async () => (await getArtistTracks(artist.id)).map(mapSongToTrack)}
      favorite={{ isOn: isArtistFavorite(artist), toggle: (icon) => toggleArtistFavorite(artist, icon) }}
      links={[{ icon: 'artist', label: t('Go to artist'), to: `/artist/${artist.id}` }]}
      onClose={onClose}
    />
  );
}

// artist: { id, name, starred }
function ArtistMenu({ artist }) {
  return (
    <OptionsMenu label={t('Options for {name}', { name: artist.name })}>
      {(close) => <ArtistActions artist={artist} onClose={close} />}
    </OptionsMenu>
  );
}

export default ArtistMenu;
