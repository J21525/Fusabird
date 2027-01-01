import { useParams } from 'react-router-dom';
import CoverImage from '../Components/Atoms/generalImage.jsx';
import Text from '../Components/Atoms/generalText.jsx';
import TextLink from '../Components/Atoms/generalLink.jsx';
import IconButton from '../Components/Atoms/generalIconButton.jsx';
import AlbumMenu from '../Components/Molecules/AlbumMenu.jsx';
import DetailHeader from '../Components/Molecules/DetailHeader.jsx';
import PlaybackActions from '../Components/Molecules/PlaybackActions.jsx';
import ExternalLinks from '../Components/Molecules/ExternalLinks.jsx';
import TagList from '../Components/Molecules/TagList.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import LoadingView from '../Components/Molecules/LoadingView.jsx';
import TrackList from '../Components/Organisms/TrackList.jsx';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { useFavorites } from '../hooks/useFavorites.js';
import { useSectionPlace } from '../hooks/useSectionPlace.js';
import { useSongList } from '../hooks/useSongList.js';
import { getAlbumDetails } from '../services/musicService.js';
import { getAlbumCoverUrl } from '../utils/mappers.js';
import { formatBytes, formatDuration } from '../utils/formatTime.js';
import { buildAlbumLinks } from '../utils/externalLinks.js';
import { plural, t } from '../i18n/index.js';

// The server returns genres in different shapes depending on the version; normalize them
const readGenres = (album) => {
  if (album.genres?.length) return album.genres.map((genre) => genre.name);
  if (album.genre) return album.genre.split(/[;/]/).map((genre) => genre.trim()).filter(Boolean);
  return [];
};

function AlbumPage() {
  const { albumId } = useParams();
  const { data: album, isLoading, error } = useRemoteData(getAlbumDetails, albumId);
  const { toTracks, listPropsFor, playAll } = useSongList();

  const asidePlace = useSectionPlace('album');
  const { isAlbumFavorite, toggleAlbumFavorite } = useFavorites();

  if (isLoading) return <LoadingView shape="detail" label={t('Loading the album')} />;
  if (error || !album) return <EmptyState message={t("The album couldn't be loaded.")} mood="offline" />;

  const isFavorite = isAlbumFavorite(album);
  const songs = album.song ?? [];
  const totalSize = songs.reduce((sum, song) => sum + (song.size ?? 0), 0);
  const totalPlays = album.playCount ?? songs.reduce((sum, song) => sum + (song.playCount ?? 0), 0);

  const details = [
    album.year,
    plural(songs.length, '{count} track', '{count} tracks'),
    formatDuration(album.duration),
    totalSize > 0 && formatBytes(totalSize),
    plural(totalPlays, '{count} play', '{count} plays'),
  ]
    .filter(Boolean)
    .join(' • ');

  const genres = readGenres(album).map((name) => ({
    id: name,
    label: name,
    to: `/genre/${encodeURIComponent(name)}`,
  }));
  const labels = (album.recordLabels ?? []).map((label) => ({ id: label.name, label: label.name }));
  const links = buildAlbumLinks({
    name: album.name,
    artist: album.artist,
    musicBrainzId: album.musicBrainzId,
  });

  return (
    <section>
      <DetailHeader
        image={
          <CoverImage
            image={getAlbumCoverUrl(album, 500)}
            alt={album.name}
            variant="large"
            onClick={() => playAll(songs)}
          />
        }
        label={t('Album')}
        title={album.name}
        meta={
          <>
            <Text text={details} />
            <Text>
              {album.artistId ? (
                <TextLink text={album.artist} to={`/artist/${album.artistId}`} />
              ) : (
                album.artist
              )}
            </Text>
          </>
        }
      >
        <PlaybackActions tracks={toTracks(songs)} hasMenu />
        <div className="album-options">
          <IconButton
            icon={isFavorite ? 'heart' : 'heart-outline'}
            label={isFavorite ? t('Remove the album from favorites') : t('Add the album to favorites')}
            active={isFavorite}
            onClick={(event) => toggleAlbumFavorite(album, event.currentTarget)}
          />
          <AlbumMenu album={album} />
        </div>
      </DetailHeader>

      <div className={`detail-layout at-${asidePlace}`}>
        <div className="detail-main">
          <TrackList songs={songs} lead="number" showPlays {...listPropsFor(songs)} />
        </div>
        <aside className="detail-aside">
          <TagList title={t('Genres')} items={genres} />
          <TagList title={t('Record label')} items={labels} />
          <ExternalLinks links={links} />
        </aside>
      </div>
    </section>
  );
}

export default AlbumPage;
