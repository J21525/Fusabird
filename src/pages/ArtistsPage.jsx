import Text from '../Components/Atoms/generalText.jsx';
import ArtistCard from '../Components/Molecules/ArtistCard.jsx';
import CollectionBrowser from '../Components/Organisms/CollectionBrowser.jsx';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { getArtists } from '../services/musicService.js';
import { localized, t } from '../i18n/index.js';

const SORT_OPTIONS = localized(() => ({
  name: { label: t('Name'), type: 'text', getValue: (artist) => artist.name },
  albumCount: { label: t('Albums'), type: 'number', getValue: (artist) => artist.albumCount ?? 0 },
  songCount: { label: t('Songs'), type: 'number', getValue: (artist) => artist.songCount ?? 0 },
  initial: {
    label: t('First letter'),
    type: 'text',
    getValue: (artist) => (artist.name ?? '').trim().charAt(0),
  },
  starred: { label: t('Favorites first'), type: 'number', getValue: (artist) => (artist.starred ? 1 : 0) },
}));
const INITIAL_SORT = { key: 'name', direction: 'asc' };
const getSearchText = (artist) => artist.name;

function ArtistsPage() {
  const { data: artists, isLoading, error } = useRemoteData(getArtists, null);

  return (
    <section>
      <div className="page-title">
        <Text text={t('Artists')} variant="page" />
      </div>
      <CollectionBrowser
        items={artists ?? []}
        sortOptions={SORT_OPTIONS}
        initialSort={INITIAL_SORT}
        getSearchText={getSearchText}
        searchPlaceholder={t('Filter by name')}
        isLoading={isLoading}
        error={error}
        emptyMessage={t('Your library has no artists yet.')}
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
