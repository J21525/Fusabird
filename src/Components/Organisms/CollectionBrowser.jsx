import CollectionToolbar from '../Molecules/CollectionToolbar.jsx';
import EmptyState from '../Molecules/EmptyState.jsx';
import LoadingView from '../Molecules/LoadingView.jsx';
import Pagination from '../Molecules/Pagination.jsx';
import { useCollectionView } from '../../hooks/useCollectionView.js';
import { t } from '../../i18n/index.js';

const DEFAULT_PAGE_SIZE_OPTIONS = [12, 24, 48, 96];

// Client-side filter, sort and pagination for large collections (albums, artists, genres, playlists).
// The page decides how items look through `renderItems`, e.g. a card grid.
function CollectionBrowser({
  items,
  sortOptions,
  getSearchText,
  initialSort,
  searchPlaceholder,
  isLoading,
  isLoadingMore,
  error,
  emptyMessage = t('Nothing to show.'),
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  renderItems,
}) {
  const view = useCollectionView(items, {
    sortOptions,
    getSearchText,
    initialSort,
    defaultPageSize: pageSizeOptions[1] ?? pageSizeOptions[0],
  });

  if (isLoading) return <LoadingView shape="cards" />;
  if (error && items.length === 0) return <EmptyState message={t("The list couldn't be loaded. Check that your server is on.")} mood="offline" />;
  if (items.length === 0 && !isLoadingMore) return <EmptyState message={emptyMessage} mood="empty" />;

  return (
    <>
      <CollectionToolbar
        searchText={view.searchText}
        onSearchChange={view.setSearchText}
        searchPlaceholder={searchPlaceholder}
        sortOptions={sortOptions}
        sort={view.sort}
        onSortKeyChange={view.setSortKey}
        onToggleDirection={view.toggleDirection}
        filteredCount={view.filteredCount}
        totalCount={view.totalCount}
        isLoadingMore={isLoadingMore}
      />

      {view.filteredCount === 0 ? (
        <EmptyState message={t('No items match the filter.')} mood="searching" />
      ) : (
        renderItems(view.pageItems)
      )}

      <Pagination
        page={view.page}
        pageCount={view.pageCount}
        pageSize={view.pageSize}
        totalItems={view.filteredCount}
        pageSizeOptions={pageSizeOptions}
        onPageChange={view.goToPage}
        onPageSizeChange={view.changePageSize}
      />
    </>
  );
}

export default CollectionBrowser;
