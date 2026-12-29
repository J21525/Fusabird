import { Link } from 'react-router-dom';
import CoverImage from '../Atoms/generalImage.jsx';
import Text from '../Atoms/generalText.jsx';
import { getArtistPhotoUrl } from '../../utils/mappers.js';
import '../Molecules/ArtistCard.css';

function ArtistCard({ artist, subtitle }) {
  const albumCount = artist.albumCount ?? 0;
  const detail = subtitle ?? `${albumCount} ${albumCount === 1 ? 'album' : 'albums'}`;

  return (
    <Link to={`/artist/${artist.id}`} className="artist-card">
      <CoverImage image={getArtistPhotoUrl(artist, 300)} alt={artist.name} variant="artist" />
      <Text text={artist.name} variant="song" />
      <Text text={detail} />
    </Link>
  );
}

export default ArtistCard;
