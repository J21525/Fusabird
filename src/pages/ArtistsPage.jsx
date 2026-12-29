import Text from '../Components/Atoms/generalText.jsx';
import ArtistCard from '../Components/Molecules/ArtistCard.jsx';
import CollectionBrowser from '../Components/Organisms/CollectionBrowser.jsx';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { getArtists } from '../services/musicService.js';

const SORT_OPTIONS = {
  name: { label: 'Name', type: 'text', getValue: (artist) => artist.name },
  albumCount: { label: 'Albums', type: 'number', getValue: (artist) => artist.albumCount ?? 0 },
  songCount: { label: 'Songs', type: 'number', getValue: (artist) => artist.songCount ?? 0 },
  initial: {
    label: 'First letter',
    type: 'text',
    getValue: (artist) => (artist.name ?? '').trim().charAt(0),
  },
  starred: { label: 'Favorites first', type: 'number', getValue: (artist) => (artist.starred ? 1 : 0) },
};
const INITIAL_SORT = { key: 'name', direction: 'asc' };
const getSearchText = (artist) => artist.name;

function ArtistsPage() {
  const { data: artists, isLoading, error } = useRemoteData(getArtists, null);

  return (
    <section>
      <div className="page-title">
        <Text text="Artists" variant="section" />
      </div>
      <CollectionBrowser
        items={artists ?? []}
        sortOptions={SORT_OPTIONS}
        initialSort={INITIAL_SORT}
        getSearchText={getSearchText}
        searchPlaceholder="Filter by name"
        isLoading={isLoading}
        error={error}
        emptyMessage="Your library has no artists yet."
        renderItems={(visibleArtists) => (
          <div className="grid-artists">
            {visibleArtists.map((artist) => (
              <ArtistCard key={artist.id} artist={artist} />
            ))}
          </div>
        )}
      />
    </section>
  );
}

export default ArtistsPage;
