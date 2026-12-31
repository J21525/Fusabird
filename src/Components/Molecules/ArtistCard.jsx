import { Link } from 'react-router-dom';
import ArtistMenu from './ArtistMenu.jsx';
import CoverImage from '../Atoms/generalImage.jsx';
import Text from '../Atoms/generalText.jsx';
import { getArtistPhotoUrl } from '../../utils/mappers.js';
import { plural, readText } from '../../i18n/index.js';
import '../Molecules/songCard.css';
import '../Molecules/ArtistCard.css';

// The link covers the whole card, and the options are over it
function ArtistCard({ artist, subtitle }) {
  const albumCount = artist.albumCount ?? 0;
  const detail = readText(subtitle) ?? plural(albumCount, '{count} album', '{count} albums');

  return (
    <div className="artist-card">
      <div className="song-card-cover artist-card-cover">
        <CoverImage image={getArtistPhotoUrl(artist, 300)} alt="" variant="artist" />
        <div className="song-card-options">
          <ArtistMenu artist={artist} />
        </div>
      </div>
      <Link to={`/artist/${artist.id}`} className="artist-card-link">
        <Text text={artist.name} variant="song" />
        <Text text={detail} />
      </Link>
    </div>
  );
}

export default ArtistCard;
