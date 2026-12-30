import { useMemo, useRef, useState } from 'react';
import TrackRow from '../Molecules/TrackRow.jsx';
import EmptyState from '../Molecules/EmptyState.jsx';
import CollectionToolbar from '../Molecules/CollectionToolbar.jsx';
import FilterBar from '../Molecules/FilterBar.jsx';
import Pagination from '../Molecules/Pagination.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { useCollectionView } from '../../hooks/useCollectionView.js';
import { useVideoLibrary } from '../../hooks/useVideoLibrary.js';
import { NO_FILTERS, describeFilters, matchesFilters } from '../../utils/trackFilters.js';
import { animateList } from '../../utils/motion.js';
import { mapSongToTrack } from '../../utils/mappers.js';
import { showNotice } from '../../utils/notices.js';
import { toTimestamp } from '../../utils/sortValues.js';
import '../Organisms/TrackList.css';

// Items are { song, originalIndex }, which keeps the original order available after sorting
const SORT_OPTIONS = {
  title: { label: 'Title', type: 'text', getValue: (entry) => entry.song.title },
  artist: { label: 'Artist', type: 'text', getValue: (entry) => entry.song.artist },
  album: { label: 'Album', type: 'text', getValue: (entry) => entry.song.album },
  duration: { label: 'Duration', type: 'number', getValue: (entry) => entry.song.duration },
  plays: { label: 'Plays', type: 'number', getValue: (entry) => entry.song.playCount ?? 0 },
  year: { label: 'Year', type: 'number', getValue: (entry) => entry.song.year ?? 0 },
  genre: { label: 'Genre', type: 'text', getValue: (entry) => entry.song.genre },
  bitRate: { label: 'Quality (kbps)', type: 'number', getValue: (entry) => entry.song.bitRate ?? 0 },
  format: { label: 'Format', type: 'text', getValue: (entry) => entry.song.suffix },
  added: {
    label: 'Date added',
    type: 'number',
    getValue: (entry) => toTimestamp(entry.song.created ?? entry.song.createdAt),
  },
  lastPlayed: {
    label: 'Last played',
    type: 'number',
    getValue: (entry) => toTimestamp(entry.song.playDate ?? entry.song.played),
  },
  starred: {
    label: 'Date favorited',
    type: 'number',
    getValue: (entry) => toTimestamp(entry.song.starredAt ?? entry.song.starred),
  },
};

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
      aria-label={`Sort by ${label}`}
    >
      {label}
      {isActive && <Icon name={sort.direction === 'asc' ? 'sort-up' : 'sort-down'} size={16} />}
    </button>
  );
}

// Song list with filtering, column sorting and pagination.
// onPlaySong(index, orderedSongs): the queue is built from the songs as displayed (filtered and sorted).
// onRemove(song, originalIndex): index in the original list (for playlists).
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
  emptyMessage = 'No songs to show.',
}) {
  const entries = useMemo(() => songs.map((song, originalIndex) => ({ song, originalIndex })), [songs]);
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
  const view = useCollectionView(listed, {
    sortOptions: SORT_OPTIONS,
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
    showNotice(`“${song.title}” plays next.`);
  };

  const rowsRef = useRef(null);
  const cycleSort = (key) => animateList(rowsRef.current, () => view.cycleSort(key));
  const setSortKey = (key) => animateList(rowsRef.current, () => view.setSortKey(key));
  const toggleDirection = () => animateList(rowsRef.current, () => view.toggleDirection());

  const changeFilters = (next) =>
    animateList(rowsRef.current, () => {
      setFilters(next);
      view.resetPage();
    });

  if (songs.length === 0) return <EmptyState message={emptyMessage} mood="empty" />;

  const leadWidth = lead === 'cover' ? 'calc(var(--row-cover) + 8px)' : '36px';
  const actionsWidth = onRemove ? '80px' : '40px';
  const columns = [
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
  const compactColumns = `${leadWidth} minmax(0, 1fr) 40px 40px`;
  const touchColumns = `${leadWidth} minmax(0, 1fr) 44px 44px`;

  return (
    <div className="track-list" style={{ '--cols': columns, '--cols-compact': compactColumns, '--cols-touch': touchColumns }}>
      {showToolbar && (
        <CollectionToolbar
          searchText={view.searchText}
          onSearchChange={view.setSearchText}
          searchPlaceholder="Filter by title, artist, album or genre"
          sortOptions={SORT_OPTIONS}
          sort={view.sort}
          onSortKeyChange={setSortKey}
          onToggleDirection={toggleDirection}
          filteredCount={view.filteredCount}
          totalCount={songs.length}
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
        <span className="track-list-head-lead">{lead === 'number' ? '#' : ''}</span>
        <SortHeader label="Title" sortKey="title" sort={view.sort} onSort={cycleSort} />
        {showAlbum && (
          <SortHeader label="Album" sortKey="album" sort={view.sort} onSort={cycleSort} className="col-album" />
        )}
        <SortHeader label="Time" sortKey="duration" sort={view.sort} onSort={cycleSort} className="col-time" />
        <span />
        {showPlays && (
          <SortHeader label="Plays" sortKey="plays" sort={view.sort} onSort={cycleSort} className="col-plays" />
        )}
        <span />
      </div>

      {view.filteredCount === 0 ? (
        <EmptyState message="No songs match these filters. Remove one of them or change the text." />
      ) : (
        <ul className="track-list-body" ref={rowsRef}>
          {view.pageItems.map((entry, index) => (
            <TrackRow
              key={`${entry.song.id}-${entry.originalIndex}`}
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
              onRemove={onRemove ? () => onRemove(entry.song, entry.originalIndex) : undefined}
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
