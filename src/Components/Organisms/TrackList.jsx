import { useMemo, useRef, useState } from 'react';
import TrackRow from '../Molecules/TrackRow.jsx';
import EmptyState from '../Molecules/EmptyState.jsx';
import CollectionToolbar from '../Molecules/CollectionToolbar.jsx';
import FilterBar from '../Molecules/FilterBar.jsx';
import Pagination from '../Molecules/Pagination.jsx';
import Button from '../Atoms/generalbutton.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { useListDrag } from '../../hooks/useListDrag.js';
import { useCollectionView } from '../../hooks/useCollectionView.js';
import { useVideoLibrary } from '../../hooks/useVideoLibrary.js';
import { NO_FILTERS, describeFilters, matchesFilters } from '../../utils/trackFilters.js';
import { animateList } from '../../utils/motion.js';
import { mapSongToTrack } from '../../utils/mappers.js';
import { showNotice } from '../../utils/notices.js';
import { toTimestamp } from '../../utils/sortValues.js';
import { localized, t } from '../../i18n/index.js';
import '../Organisms/TrackList.css';

// Items are { song, originalIndex }, which keeps the original order available after sorting
const SORT_OPTIONS = localized(() => ({
  title: { label: t('Title'), type: 'text', getValue: (entry) => entry.song.title },
  artist: { label: t('Artist'), type: 'text', getValue: (entry) => entry.song.artist },
  album: { label: t('Album'), type: 'text', getValue: (entry) => entry.song.album },
  duration: { label: t('Duration'), type: 'number', getValue: (entry) => entry.song.duration },
  plays: { label: t('Plays'), type: 'number', getValue: (entry) => entry.song.playCount ?? 0 },
  year: { label: t('Year'), type: 'number', getValue: (entry) => entry.song.year ?? 0 },
  genre: { label: t('Genre'), type: 'text', getValue: (entry) => entry.song.genre },
  bitRate: { label: t('Quality (kbps)'), type: 'number', getValue: (entry) => entry.song.bitRate ?? 0 },
  format: { label: t('Format'), type: 'text', getValue: (entry) => entry.song.suffix },
  added: {
    label: t('Date added'),
    type: 'number',
    getValue: (entry) => toTimestamp(entry.song.created ?? entry.song.createdAt),
  },
  lastPlayed: {
    label: t('Last played'),
    type: 'number',
    getValue: (entry) => toTimestamp(entry.song.playDate ?? entry.song.played),
  },
  starred: {
    label: t('Date favorited'),
    type: 'number',
    getValue: (entry) => toTimestamp(entry.song.starredAt ?? entry.song.starred),
  },
}));

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

const getSearchText = (entry) =>
  `${entry.song.title} ${entry.song.artist} ${entry.song.album} ${entry.song.genre ?? ''}`;

// Column header: cycles ascending → descending → original order
function SortHeader({ label, sortKey, sort, onSort, className }) {
  const isActive = sort?.key === sortKey;
  return (
    <button
      type="button"
      className={`track-list-sort${isActive ? ' active' : ''}${className ? ` ${className}` : ''}`}
      onClick={() => onSort(sortKey)}
      aria-label={t('Sort by {field}', { field: label })}
    >
      {label}
      {isActive && <Icon name={sort.direction === 'asc' ? 'sort-up' : 'sort-down'} size={16} />}
    </button>
  );
}

// Song list with filtering, column sorting and pagination.
// onPlaySong(index, orderedSongs): the queue is built from the songs as displayed (filtered and sorted).
// onRemove(song, originalIndex): index in the original list (for playlists). canRemove(song): for some of them only.
// emptyActions: buttons under emptyMessage
// noteOf(song): a short text under the artist. extraSorts: more sort options (a stable object).
// onKeepOrder(orderedSongs): offers to save the order of the list.
// onMove(from, to): the songs can be moved by hand, with positions of the original list. Dragging needs to see the list
// in its own order, so it is only there without filters or another order.
function TrackList({
  songs,
  lead = 'number',
  showAlbum = false,
  showPlays = false,
  showToolbar = songs.length > 10,
  showPagination = true,
  currentTrackId,
  isFavorite,
  onToggleFavorite,
  onPlaySong,
  onRemove,
  canRemove,
  noteOf,
  extraSorts,
  onKeepOrder,
  onMove,
  emptyMessage = t('No songs to show.'),
  emptyActions,
}) {
  // A row keeps its key when it moves. The same song can be in the list more than once
  const entries = useMemo(() => {
    const times = new Map();
    return songs.map((song, originalIndex) => {
      const time = times.get(song.id) ?? 0;
      times.set(song.id, time + 1);
      return { song, originalIndex, key: `${song.id}-${time}` };
    });
  }, [songs]);
  const [filters, setFilters] = useState(NO_FILTERS);
  const { findVideoFor } = useVideoLibrary();
  const tools = useMemo(() => ({ isFavorite, findVideoFor }), [isFavorite, findVideoFor]);
  const isFiltering = Object.values(filters).some(Boolean);
  const listed = useMemo(
    () => (isFiltering ? entries.filter((entry) => matchesFilters(entry.song, filters, tools)) : entries),
    [entries, filters, tools, isFiltering],
  );
  const filterSummary = useMemo(
    () => (showToolbar ? describeFilters(songs, filters, tools) : null),
    [showToolbar, songs, filters, tools],
  );
  const sortOptions = useMemo(() => ({ ...SORT_OPTIONS, ...extraSorts }), [extraSorts]);
  const view = useCollectionView(listed, {
    sortOptions,
    getSearchText,
    defaultPageSize: 50,
  });
  const orderedSongs = useMemo(
    () => view.processedItems.map((entry) => entry.song),
    [view.processedItems],
  );

  const { enqueueNext } = usePlayer();
  const playNext = (song) => {
    enqueueNext([mapSongToTrack(song)]);
    showNotice(t('“{name}” plays next.', { name: song.title }));
  };

  const rowsRef = useRef(null);
  const scrollRef = useRef(null);
  const canDrag = Boolean(onMove) && songs.length > 1 && !view.sort && !isFiltering && !view.searchText;
  const drag = useListDrag(scrollRef, (from, to) => onMove(view.pageStart + from, view.pageStart + to));
  const gripOf = (index) => ({
    onPointerDown: (event) => {
      scrollRef.current = event.currentTarget.closest('.content-area');
      drag.start(event, index);
    },
    onKeyDown: (event) => drag.moveWithKeys(event, index, view.pageItems.length),
  });
  const cycleSort = (key) => animateList(rowsRef.current, () => view.cycleSort(key));
  const setSortKey = (key) => animateList(rowsRef.current, () => view.setSortKey(key));
  const toggleDirection = () => animateList(rowsRef.current, () => view.toggleDirection());

  const changeFilters = (next) =>
    animateList(rowsRef.current, () => {
      setFilters(next);
      view.resetPage();
    });

  if (songs.length === 0) return <EmptyState message={emptyMessage} mood="empty">{emptyActions}</EmptyState>;

  const leadWidth = lead === 'cover' ? 'calc(var(--row-cover) + 8px)' : '36px';
  const actionsWidth = onRemove ? '80px' : '40px';
  const columns = [
    canDrag && '32px',
    leadWidth,
    'minmax(0, 2fr)',
    showAlbum && 'minmax(0, 1.2fr)',
    '64px', // duration
    '40px', // heart
    showPlays && '72px',
    actionsWidth,
  ]
    .filter(Boolean)
    .join(' ');
  const gripWidth = canDrag ? '32px ' : '';
  const compactColumns = `${gripWidth}${leadWidth} minmax(0, 1fr) 40px 40px`;
  const touchColumns = `${gripWidth}${leadWidth} minmax(0, 1fr) 44px 44px`;
  const movableColumns = `32px ${leadWidth} minmax(0, 1fr) 44px`; // without the heart

  return (
    <div
      className={`track-list${canDrag ? ' is-movable' : ''}`}
      style={{ '--cols': columns, '--cols-compact': compactColumns, '--cols-touch': touchColumns, '--cols-movable': movableColumns }}
    >
      {showToolbar && (
        <CollectionToolbar
          searchText={view.searchText}
          onSearchChange={view.setSearchText}
          searchPlaceholder={t('Filter by title, artist, album or genre')}
          sortOptions={sortOptions}
          sort={view.sort}
          onSortKeyChange={setSortKey}
          onToggleDirection={toggleDirection}
          filteredCount={view.filteredCount}
          totalCount={songs.length}
          sortAction={onKeepOrder && view.sort && view.filteredCount === songs.length && <Button text={t('Keep this order')} onClick={() => onKeepOrder(orderedSongs)} />}
        >
          <FilterBar
            filters={filters}
            summary={filterSummary}
            onChange={(key, value) => changeFilters({ ...filters, [key]: value })}
            onClear={() => changeFilters(NO_FILTERS)}
          />
        </CollectionToolbar>
      )}

      <div className="track-list-header">
        {canDrag && <span />}
        <span className="track-list-head-lead">{lead === 'number' ? '#' : ''}</span>
        <SortHeader label={t('Title')} sortKey="title" sort={view.sort} onSort={cycleSort} />
        {showAlbum && (
          <SortHeader label={t('Album')} sortKey="album" sort={view.sort} onSort={cycleSort} className="col-album" />
        )}
        <SortHeader label={t('Time')} sortKey="duration" sort={view.sort} onSort={cycleSort} className="col-time" />
        <span className="track-list-head-heart" />
        {showPlays && (
          <SortHeader label={t('Plays')} sortKey="plays" sort={view.sort} onSort={cycleSort} className="col-plays" />
        )}
        <span />
      </div>

      {view.filteredCount === 0 ? (
        <EmptyState message={t('No songs match these filters. Remove one of them or change the text.')} mood="searching" />
      ) : (
        <ul className="track-list-body" ref={rowsRef}>
          {view.pageItems.map((entry, index) => (
            <TrackRow
              key={entry.key}
              song={entry.song}
              index={entry.originalIndex}
              lead={lead}
              isActive={currentTrackId === entry.song.id}
              isFavorite={isFavorite(entry.song)}
              showAlbum={showAlbum}
              showPlays={showPlays}
              onPlay={() => onPlaySong(view.pageStart + index, orderedSongs)}
              onToggleFavorite={onToggleFavorite}
              onPlayNext={playNext}
              note={noteOf?.(entry.song)}
              grip={canDrag ? gripOf(index) : undefined}
              place={onMove && songs.length > 1 ? { position: entry.originalIndex + 1, count: songs.length, onMove: (position) => animateList(rowsRef.current, () => onMove(entry.originalIndex, position - 1, { isExact: true })) } : undefined}
              onRemove={onRemove && (canRemove?.(entry.song) ?? true) ? () => onRemove(entry.song, entry.originalIndex) : undefined}
            />
          ))}
        </ul>
      )}

      {showPagination && (
        <Pagination
          page={view.page}
          pageCount={view.pageCount}
          pageSize={view.pageSize}
          totalItems={view.filteredCount}
          pageSizeOptions={PAGE_SIZE_OPTIONS}
          onPageChange={view.goToPage}
          onPageSizeChange={view.changePageSize}
        />
      )}
    </div>
  );
}

export default TrackList;
