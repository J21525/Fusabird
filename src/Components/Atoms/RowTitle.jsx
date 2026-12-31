import { t } from '../../i18n/index.js';
import '../Atoms/RowTitle.css';

// Name of a song in a list. It plays it, so the keyboard and screen readers can do the same as a click on the row.
function RowTitle({ text, isActive, onPlay }) {
  return (
    <button type="button" className="row-play title-song" aria-label={t('Play {name}', { name: text })} aria-current={isActive || undefined} onClick={onPlay}>
      {text}
    </button>
  );
}

export default RowTitle;
