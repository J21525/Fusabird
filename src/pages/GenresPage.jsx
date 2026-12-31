import Text from '../Components/Atoms/generalText.jsx';
import GenreCard from '../Components/Molecules/GenreCard.jsx';
import CollectionBrowser from '../Components/Organisms/CollectionBrowser.jsx';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { getGenres } from '../services/musicService.js';
import { localized, t } from '../i18n/index.js';

const SORT_OPTIONS = localized(() => ({
  value: { label: t('Name'), type: 'text', getValue: (genre) => genre.value },
  songCount: { label: t('Songs'), type: 'number', getValue: (genre) => genre.songCount },
  albumCount: { label: t('Albums'), type: 'number', getValue: (genre) => genre.albumCount },
  songsPerAlbum: {
    label: t('Songs per album'),
    type: 'number',
    getValue: (genre) => (genre.albumCount ? genre.songCount / genre.albumCount : 0),
  },
  length: { label: t('Name length'), type: 'number', getValue: (genre) => genre.value?.length ?? 0 },
}));
const INITIAL_SORT = { key: 'songCount', direction: 'desc' };
const getSearchText = (genre) => genre.value;

function GenresPage() {
  const { data: genres, isLoading, error } = useRemoteData(getGenres, null);

  return (
    <section>
      <div className="page-title">
        <Text text={t('Genres')} variant="page" />
      </div>
      <CollectionBrowser
        items={genres ?? []}
        sortOptions={SORT_OPTIONS}
        initialSort={INITIAL_SORT}
        getSearchText={getSearchText}
        searchPlaceholder={t('Filter by name')}
        isLoading={isLoading}
        error={error}
        emptyMessage={t('Your library has no genres yet.')}
        renderItems={(visibleGenres) => (
          <div className="grid-genres">
            {visibleGenres.map((genre) => (
              <GenreCard key={genre.value} genre={genre} />
            ))}
          </div>
        )}
      />
    </section>
  );
}

export default GenresPage;
