import { Link } from 'react-router-dom';
import { locale, t } from '../../i18n/index.js';
import '../Molecules/BarList.css';

// Horizontal bars scaled against the highest value.
// items: [{ key, label, value, valueLabel?, to? }]
function BarList({ items, emptyText = t('No data yet.') }) {
  if (items.length === 0) return <p className="bar-list-empty">{emptyText}</p>;
  const max = Math.max(...items.map((item) => item.value), 1);

  return (
    <ul className="bar-list">
      {items.map((item) => (
        <li key={item.key ?? item.label} className="bar-list-item">
          <div className="bar-list-head">
            {item.to ? (
              <Link to={item.to} className="bar-list-label">
                {item.label}
              </Link>
            ) : (
              <span className="bar-list-label">{item.label}</span>
            )}
            <span className="bar-list-value">{item.valueLabel ?? item.value.toLocaleString(locale)}</span>
          </div>
          <div className="bar-list-track">
            <div className="bar-list-fill" style={{ width: `${Math.max(2, (item.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default BarList;
