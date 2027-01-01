import Input from '../Atoms/generalInput.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import FilterSelect from './FilterSelect.jsx';
import { plural, t } from '../../i18n/index.js';
import '../Molecules/SearchBar.css';
import '../Molecules/CollectionToolbar.css';

// Text filter, sort key and direction, plus a count summary ("1,234 items").
// children: more filters, such as <FilterBar />
// sortOptions: { key: { label } }. sortAction: a button about the order, next to it
function CollectionToolbar({
  searchText,
  onSearchChange,
  searchPlaceholder = t('Filter this list'),
  sortOptions,
  sort,
  onSortKeyChange,
  onToggleDirection,
  filteredCount,
  totalCount,
  isLoadingMore = false,
  defaultSortLabel = t('Original order'),
  sortAction,
  children,
}) {
  const selectOptions = [
    { value: '', label: defaultSortLabel },
    ...Object.entries(sortOptions).map(([key, option]) => ({ value: key, label: option.label })),
  ];

  const isFiltered = filteredCount !== totalCount;

  return (
    <div className="collection-toolbar">
      <div className="collection-toolbar-controls">
        <div className="search-container collection-search">
          <span className="search-icon">
            <Icon name="search" size={18} />
          </span>
          <Input
            placeholder={searchPlaceholder}
            label={searchPlaceholder}
            value={searchText}
            onChange={(event) => onSearchChange(event.target.value)}
          />
          {searchText && (
            <IconButton
              icon="close"
              label={t('Clear filter')}
              size={18}
              onClick={() => onSearchChange('')}
            />
          )}
        </div>

        <div className="collection-sort">
          <FilterSelect
            options={selectOptions}
            value={sort?.key ?? ''}
            onChange={onSortKeyChange}
            label={t('Sort by')}
            prefix={t('Order:')}
            isOn={false}
          />
          <IconButton
            icon={sort?.direction === 'desc' ? 'sort-down' : 'sort-up'}
            label={sort?.direction === 'desc' ? t('Descending') : t('Ascending')}
            disabled={!sort}
            onClick={onToggleDirection}
          />
          {sortAction}
        </div>
      </div>

      {children}

      <p className="collection-summary" aria-live="polite">
        {plural(filteredCount, '{count} item', '{count} items')}
        {isFiltered && ` (${t('filtered from {count}', { count: totalCount })})`}
        {isLoadingMore && ` · ${t('loading more…')}`}
      </p>
    </div>
  );
}

export default CollectionToolbar;
