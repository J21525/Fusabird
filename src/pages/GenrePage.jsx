import { useParams } from 'react-router-dom';
import Text from '../Components/Atoms/generalText.jsx';
import DetailHeader from '../Components/Molecules/DetailHeader.jsx';
import SectionFrame from '../Components/Molecules/SectionFrame.jsx';
import PlaybackActions from '../Components/Molecules/PlaybackActions.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import LoadingView from '../Components/Molecules/LoadingView.jsx';
import TrackList from '../Components/Organisms/TrackList.jsx';
import GenreChips from './GenreChips.jsx';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { useSongList } from '../hooks/useSongList.js';
import { getSongsByGenre } from '../services/musicService.js';
import { plural, t } from '../i18n/index.js';

function GenrePage() {
  const { genreName } = useParams();
  const { data, isLoading, error } = useRemoteData(getSongsByGenre, genreName);
  const { toTracks, listPropsFor } = useSongList();
  const songs = data ?? [];

  return (
    <SectionFrame page="home" menu={<GenreChips activeGenre={genreName} />}>
      {isLoading && <LoadingView label={t('Loading the songs')} />}
      {!isLoading && error && <EmptyState message={t("The songs in this genre couldn't be loaded.")} mood="offline" />}

      {!isLoading && !error && (
        <>
          <DetailHeader
            label={t('Genre')}
            title={genreName}
            meta={<Text text={plural(songs.length, '{count} song', '{count} songs')} />}
          >
            <PlaybackActions tracks={toTracks(songs)} />
          </DetailHeader>
          <TrackList
            songs={songs}
            lead="cover"
            showAlbum
            emptyMessage={t('There are no songs in this genre.')}
            {...listPropsFor(songs)}
          />
        </>
      )}
    </SectionFrame>
  );
}

export default GenrePage;
