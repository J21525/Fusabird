import { Link } from 'react-router-dom';
import LazyImage from '../Atoms/generalLazyImage.jsx';
import { t } from '../../i18n/index.js';
import '../Molecules/RankedList.css';

// Numbered list with covers: most played songs, artists or albums.
// items: [{ key, title, subtitle?, cover?, to?, valueLabel, round? }]
function RankedList({ items, emptyText = t('No data yet.') }) {
  if (items.length === 0) return <p className="ranked-list-empty">{emptyText}</p>;

  return (
    <ol className="ranked-list">
      {items.map((item, index) => (
        <li key={item.key} className="ranked-list-item">
          <span className="ranked-list-position">{index + 1}</span>
          <LazyImage className={`ranked-list-cover${item.round ? ' round' : ''}`} src={item.cover} />
          <div className="ranked-list-text">
            {item.to ? (
              <Link to={item.to} className="ranked-list-title">
                {item.title}
              </Link>
            ) : (
              <span className="ranked-list-title">{item.title}</span>
            )}
            {item.subtitle && <span className="ranked-list-subtitle">{item.subtitle}</span>}
          </div>
          <span className="ranked-list-value">{item.valueLabel}</span>
        </li>
      ))}
    </ol>
  );
}

export default RankedList;
