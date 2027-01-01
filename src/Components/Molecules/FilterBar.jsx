import Icon from '../Atoms/generalIcon.jsx';
import FilterSelect from './FilterSelect.jsx';
import { locale, t } from '../../i18n/index.js';
import '../Molecules/FilterBar.css';

// Quick filters of a song list. summary: from describeFilters()
function FilterBar({ filters, summary, onChange, onClear }) {
  const isFiltering = Object.values(filters).some(Boolean);
  return (
    <div className="filter-bar" role="group" aria-label={t('Quick filters')}>
      {summary.chips.map(({ key, label, count }) => (
        <button
          key={key}
          type="button"
          className="filter-chip"
          aria-pressed={filters[key]}
          disabled={count === 0 && !filters[key]}
          onClick={() => onChange(key, !filters[key])}
        >
          <Icon name={filters[key] ? 'check' : 'plus'} size={16} />
          {label}
          <span className="filter-chip-count">{count.toLocaleString(locale)}</span>
        </button>
      ))}
      {summary.genres.length > 0 && (
        <FilterSelect
          label={t('Genre')}
          options={[{ value: '', label: t('All genres') }, ...summary.genres]}
          value={filters.genre}
          onChange={(value) => onChange('genre', value)}
        />
      )}
      {summary.decades.length > 0 && (
        <FilterSelect
          label={t('Decade')}
          options={[{ value: '', label: t('All decades') }, ...summary.decades]}
          value={filters.decade}
          onChange={(value) => onChange('decade', value)}
        />
      )}
      {isFiltering && (
        <button type="button" className="filter-clear" onClick={onClear}>
          {t('Clear filters')}
        </button>
      )}
    </div>
  );
}

export default FilterBar;
