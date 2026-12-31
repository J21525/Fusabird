import { Link } from 'react-router-dom';
import Text from '../Atoms/generalText.jsx';
import { plural } from '../../i18n/index.js';
import '../Molecules/GenreCard.css';

// Each genre gets a stable color derived from its name
const hueFromName = (name) =>
  [...name].reduce((sum, character) => sum + character.charCodeAt(0), 0) % 360;

function GenreCard({ genre }) {
  const hue = hueFromName(genre.value);
  const background = `linear-gradient(135deg, hsl(${hue} 50% 32%), hsl(${(hue + 40) % 360} 55% 18%))`;

  return (
    <Link
      to={`/genre/${encodeURIComponent(genre.value)}`}
      className="genre-card"
      style={{ background }}
    >
      <Text text={genre.value} variant="song" />
      <Text text={plural(genre.songCount ?? 0, '{count} song', '{count} songs')} />
    </Link>
  );
}

export default GenreCard;
