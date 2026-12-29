import Text from '../Components/Atoms/generalText.jsx';
import CardGrid from '../Components/Organisms/CardGrid.jsx';
import CollectionBrowser from '../Components/Organisms/CollectionBrowser.jsx';
import { useFullCollection } from '../hooks/useFullCollection.js';
import { usePlayer } from '../hooks/usePlayer.js';
import { getAlbumList } from '../services/musicService.js';
import { mapAlbumToCard } from '../utils/mappers.js';
import { toTimestamp } from '../utils/sortValues.js';

const PAGE_SIZE = 500; // maximum allowed by the API per request
const fetchAlbumsPage = (offset, size) => getAlbumList('alphabeticalByName', size, offset);

const SORT_OPTIONS = {
  name: { label: 'Title', type: 'text', getValue: (album) => album.name },
  artist: { label: 'Artist', type: 'text', getValue: (album) => album.artist },
  year: { label: 'Year', type: 'number', getValue: (album) => album.year },
  songCount: { label: 'Songs', type: 'number', getValue: (album) => album.songCount },
  duration: { label: 'Duration', type: 'number', getValue: (album) => album.duration },
  genre: { label: 'Genre', type: 'text', getValue: (album) => album.genre },
  playCount: { label: 'Plays', type: 'number', getValue: (album) => album.playCount ?? 0 },
  created: { label: 'Date added', type: 'number', getValue: (album) => toTimestamp(album.created) },
  played: { label: 'Last played', type: 'number', getValue: (album) => toTimestamp(album.played) },
  starred: { label: 'Favorites first', type: 'number', getValue: (album) => (album.starred ? 1 : 0) },
};
const INITIAL_SORT = { key: 'name', direction: 'asc' };
const getSearchText = (album) => `${album.name} ${album.artist ?? ''} ${album.genre ?? ''}`;

function AlbumsPage() {
  const { playItem } = usePlayer();
  const { items, isLoading, isLoadingMore, error } = useFullCollection(fetchAlbumsPage, PAGE_SIZE);

  return (
    <section>
      <div className="page-title">
        <Text text="Albums" variant="section" />
      </div>
      <CollectionBrowser
        items={items}
        sortOptions={SORT_OPTIONS}
        initialSort={INITIAL_SORT}
        getSearchText={getSearchText}
        searchPlaceholder="Filter by title, artist or genre"
        isLoading={isLoading}
        isLoadingMore={isLoadingMore}
        error={error}
        emptyMessage="Your library has no albums yet."
        renderItems={(visibleAlbums) => (
          <CardGrid items={visibleAlbums.map(mapAlbumToCard)} onPlayItem={playItem} />
        )}
      />
    </section>
  );
}

export default AlbumsPage;
