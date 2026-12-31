import DetailHeader from '../Components/Molecules/DetailHeader.jsx';
import PlaybackActions from '../Components/Molecules/PlaybackActions.jsx';
import Text from '../Components/Atoms/generalText.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import LoadingView from '../Components/Molecules/LoadingView.jsx';
import TrackList from '../Components/Organisms/TrackList.jsx';
import { useFullCollection } from '../hooks/useFullCollection.js';
import { useSongList } from '../hooks/useSongList.js';
import { getAllSongs } from '../services/musicService.js';
import { plural, t } from '../i18n/index.js';

const PAGE_SIZE = 500;

function TracksPage() {
  const { items: songs, isLoading, isLoadingMore, error } = useFullCollection(getAllSongs, PAGE_SIZE);
  const { toTracks, listPropsFor } = useSongList();

  return (
    <section>
      <DetailHeader
        label={t('Library')}
        title={t('Tracks')}
        meta={
          <Text
            text={`${plural(songs.length, '{count} track', '{count} tracks')}${isLoadingMore ? ` (${t('loading more…')})` : ''}`}
          />
        }
      >
        <PlaybackActions tracks={toTracks(songs)} />
      </DetailHeader>

      {isLoading && <LoadingView label={t('Loading the tracks')} />}
      {error && songs.length === 0 && <EmptyState message={t("The tracks couldn't be loaded.")} mood="offline" />}
      {!isLoading && (songs.length > 0 || !error) && (
        <TrackList
          songs={songs}
          lead="cover"
          showAlbum
          showPlays
          showToolbar
          emptyMessage={t('Your library has no tracks yet.')}
          {...listPropsFor(songs)}
        />
      )}
    </section>
  );
}

export default TracksPage;
