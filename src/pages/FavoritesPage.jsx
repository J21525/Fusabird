import Text from '../Components/Atoms/generalText.jsx';
import DetailHeader from '../Components/Molecules/DetailHeader.jsx';
import PlaybackActions from '../Components/Molecules/PlaybackActions.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import TrackList from '../Components/Organisms/TrackList.jsx';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { useSongList } from '../hooks/useSongList.js';
import { getStarredSongs } from '../services/musicService.js';

function FavoritesPage() {
  const { data, isLoading, error } = useRemoteData(getStarredSongs, null);
  const { toTracks, listPropsFor } = useSongList();
  const songs = data ?? [];

  return (
    <section>
      <DetailHeader
        label="Library"
        title="Favorite songs"
        meta={<Text text={`${songs.length} songs`} />}
      >
        <PlaybackActions tracks={toTracks(songs)} />
      </DetailHeader>

      {isLoading && <EmptyState message="Loading favorites..." />}
      {error && <EmptyState message="Your favorites couldn't be loaded." />}
      {!isLoading && !error && (
        <TrackList
          songs={songs}
          lead="cover"
          showAlbum
          showPlays
          emptyMessage="You have no favorites yet. Press the heart on any song to save it here."
          {...listPropsFor(songs)}
        />
      )}
    </section>
  );
}

export default FavoritesPage;
