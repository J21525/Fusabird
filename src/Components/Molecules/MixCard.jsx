import Icon from '../Atoms/generalIcon.jsx';
import { t } from '../../i18n/index.js';
import '../Molecules/MixCard.css';

// Auto-generated queue card. The hue comes from the title, so each mix keeps its own color.
const hueFromText = (text) => [...text].reduce((total, char) => (total * 31 + char.charCodeAt(0)) % 360, 7);

function MixCard({ title, description, isLoading, onPlay }) {
  const hue = hueFromText(title);

  return (
    <button
      type="button"
      className="mix-card"
      style={{ '--mix-hue': hue }}
      onClick={onPlay}
      disabled={isLoading}
      aria-label={t('Play {name}', { name: title })}
    >
      <span className="mix-card-icon">
        <Icon name="mix" size={22} />
      </span>
      <span className="mix-card-title">{title}</span>
      <span className="mix-card-description">{description}</span>
      <span className="mix-card-play">
        <Icon name={isLoading ? 'refresh' : 'play'} size={22} />
      </span>
    </button>
  );
}

export default MixCard;
