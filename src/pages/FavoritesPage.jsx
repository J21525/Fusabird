import Text from '../Components/Atoms/generalText.jsx';
import DetailHeader from '../Components/Molecules/DetailHeader.jsx';
import PlaybackActions from '../Components/Molecules/PlaybackActions.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import LoadingView from '../Components/Molecules/LoadingView.jsx';
import TrackList from '../Components/Organisms/TrackList.jsx';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { useSongList } from '../hooks/useSongList.js';
import { getStarredSongs } from '../services/musicService.js';
import { plural, t } from '../i18n/index.js';

function FavoritesPage() {
  const { data, isLoading, error } = useRemoteData(getStarredSongs, null);
  const { toTracks, listPropsFor } = useSongList();
  const songs = data ?? [];

  return (
    <section>
      <DetailHeader
        label={t('Library')}
        title={t('Favorite songs')}
        meta={<Text text={plural(songs.length, '{count} song', '{count} songs')} />}
      >
        <PlaybackActions tracks={toTracks(songs)} />
      </DetailHeader>

      {isLoading && <LoadingView label={t('Loading your favorites')} />}
      {error && <EmptyState message={t("Your favorites couldn't be loaded.")} mood="offline" />}
      {!isLoading && !error && (
        <TrackList
          songs={songs}
          lead="cover"
          showAlbum
          showPlays
          emptyMessage={t('You have no favorites yet. Press the heart on any song to save it here.')}
          {...listPropsFor(songs)}
        />
      )}
    </section>
  );
}

export default FavoritesPage;
