import { useMemo, useState } from 'react';
import { locale } from '../i18n/index.js';

// Scroll the content back to the top when the page changes
const scrollMainToTop = () => {
  document.querySelector('.content-area')?.scrollTo({ top: 0, behavior: 'smooth' });
};

// Client-side filter, sort and pagination for a list.
//
// sortOptions: { key: { label, type: 'text' | 'number', getValue: (item) => value } }
// The list is split into pages of `pageSize` items (adjustable by the user).
export const useCollectionView = (
  items,
  { sortOptions, getSearchText, initialSort = null, defaultPageSize = 24 },
) => {
  const [searchText, setSearchTextState] = useState('');
  const [sort, setSortState] = useState(initialSort); // { key, direction } | null
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(defaultPageSize);

  const processedItems = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    let result = query
      ? items.filter((item) => getSearchText(item).toLowerCase().includes(query))
      : items;

    const option = sort ? sortOptions[sort.key] : null;
    if (option) {
      const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
      const factor = sort.direction === 'asc' ? 1 : -1;
      result = [...result].sort((a, b) => {
        const valueA = option.getValue(a);
        const valueB = option.getValue(b);
        const comparison =
          option.type === 'number'
            ? (valueA ?? 0) - (valueB ?? 0)
            : collator.compare(String(valueA ?? ''), String(valueB ?? ''));
        return comparison * factor;
      });
    }
    return result;
  }, [items, searchText, sort, sortOptions, getSearchText]);

  // If the list shrinks (e.g. after filtering), the current page can't go past the end
  const pageCount = Math.max(1, Math.ceil(processedItems.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageStart = (currentPage - 1) * pageSize;

  // Changing the filter or sort goes back to the first page
  const setSearchText = (value) => {
    setSearchTextState(value);
    setPage(1);
  };

  const setSort = (nextSort) => {
    setSortState(nextSort);
    setPage(1);
  };

  const setSortKey = (key) => {
    if (!key) return setSort(null);
    const type = sortOptions[key]?.type;
    return setSort({ key, direction: type === 'number' ? 'desc' : 'asc' });
  };

  const toggleDirection = () => {
    if (sort) setSort({ ...sort, direction: sort.direction === 'asc' ? 'desc' : 'asc' });
  };

  // Column header click: asc → desc → unsorted
  const cycleSort = (key) => {
    if (sort?.key !== key) return setSortKey(key);
    const firstDirection = sortOptions[key]?.type === 'number' ? 'desc' : 'asc';
    if (sort.direction === firstDirection) return setSort({ key, direction: firstDirection === 'asc' ? 'desc' : 'asc' });
    return setSort(null);
  };

  const goToPage = (nextPage) => {
    setPage(Math.min(Math.max(1, nextPage), pageCount));
    scrollMainToTop();
  };

  const changePageSize = (nextSize) => {
    setPageSizeState(nextSize);
    setPage(1);
  };

  return {
    resetPage: () => setPage(1),
    searchText,
    setSearchText,
    sort,
    setSortKey,
    toggleDirection,
    cycleSort,
    processedItems,
    pageItems: processedItems.slice(pageStart, pageStart + pageSize),
    page: currentPage,
    pageCount,
    pageSize,
    pageStart,
    goToPage,
    changePageSize,
    totalCount: items.length,
    filteredCount: processedItems.length,
  };
};
