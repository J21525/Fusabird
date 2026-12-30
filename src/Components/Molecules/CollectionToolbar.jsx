import Input from '../Atoms/generalInput.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import Select from '../Atoms/generalSelect.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import '../Molecules/SearchBar.css';
import '../Molecules/CollectionToolbar.css';

// Text filter, sort key and direction, plus a count summary ("1,234 items").
// children: more filters, such as <FilterBar />
// sortOptions: { key: { label } }
function CollectionToolbar({
  searchText,
  onSearchChange,
  searchPlaceholder = 'Filter this list',
  sortOptions,
  sort,
  onSortKeyChange,
  onToggleDirection,
  filteredCount,
  totalCount,
  isLoadingMore = false,
  defaultSortLabel = 'Original order',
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
              label="Clear filter"
              size={18}
              onClick={() => onSearchChange('')}
            />
          )}
        </div>

        <div className="collection-sort">
          <Select
            options={selectOptions}
            value={sort?.key ?? ''}
            onChange={onSortKeyChange}
            label="Sort by"
          />
          <IconButton
            icon={sort?.direction === 'desc' ? 'sort-down' : 'sort-up'}
            label={sort?.direction === 'desc' ? 'Descending' : 'Ascending'}
            disabled={!sort}
            onClick={onToggleDirection}
          />
        </div>
      </div>

      {children}

      <p className="collection-summary" aria-live="polite">
        {filteredCount.toLocaleString('en')} {filteredCount === 1 ? 'item' : 'items'}
        {isFiltered && ` (filtered from ${totalCount.toLocaleString('en')})`}
        {isLoadingMore && ' · loading more…'}
      </p>
    </div>
  );
}

export default CollectionToolbar;
