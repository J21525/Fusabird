import { useParams } from 'react-router-dom';
import CoverImage from '../Components/Atoms/generalImage.jsx';
import Text from '../Components/Atoms/generalText.jsx';
import Button from '../Components/Atoms/generalbutton.jsx';
import IconButton from '../Components/Atoms/generalIconButton.jsx';
import ArtistMenu from '../Components/Molecules/ArtistMenu.jsx';
import DetailHeader from '../Components/Molecules/DetailHeader.jsx';
import PlaybackActions from '../Components/Molecules/PlaybackActions.jsx';
import ExternalLinks from '../Components/Molecules/ExternalLinks.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import LoadingView from '../Components/Molecules/LoadingView.jsx';
import TrackList from '../Components/Organisms/TrackList.jsx';
import CardGrid from '../Components/Organisms/CardGrid.jsx';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { useFavorites } from '../hooks/useFavorites.js';
import { useSongList } from '../hooks/useSongList.js';
import { usePlayer } from '../hooks/usePlayer.js';
import { getArtistPage } from '../services/musicService.js';
import { getArtistPhotoUrl, mapAlbumToCard } from '../utils/mappers.js';
import { isFullAlbum, isSmallRelease } from '../utils/releaseKind.js';
import { buildArtistLinks } from '../utils/externalLinks.js';
import { plural, t } from '../i18n/index.js';

const scrollToSection = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

function ArtistPage() {
  const { artistId } = useParams();
  const { data, isLoading, error } = useRemoteData(getArtistPage, artistId);
  const { playItem } = usePlayer();
  const { toTracks, listPropsFor } = useSongList();
  const { isArtistFavorite, toggleArtistFavorite } = useFavorites();

  if (isLoading) return <LoadingView shape="detail" label={t('Loading the artist')} />;
  if (error || !data?.artist) return <EmptyState message={t("The artist couldn't be loaded.")} mood="offline" />;

  const { artist, info, songs } = data;
  const releases = artist.album ?? [];
  const albums = releases.filter(isFullAlbum).map(mapAlbumToCard);
  const smallReleases = releases.filter(isSmallRelease).map(mapAlbumToCard);
  const isFavorite = isArtistFavorite(artist);
  const favoriteSongs = songs.filter((song) => Boolean(song.starred));

  const links = buildArtistLinks({
    name: artist.name,
    musicBrainzId: artist.musicBrainzId ?? info.musicBrainzId,
    lastFmUrl: info.lastFmUrl,
  });

  return (
    <section>
      <DetailHeader
        image={
          <CoverImage
            image={getArtistPhotoUrl(artist, 500)}
            alt={artist.name}
            variant="artist-large"
          />
        }
        label={t('Artist')}
        title={artist.name}
        meta={
          <Text
            text={`${plural(releases.length, '{count} album', '{count} albums')} • ${plural(songs.length, '{count} track', '{count} tracks')}`}
          />
        }
      >
        <PlaybackActions tracks={toTracks(songs)} />
        <div className="album-options">
          <IconButton
            icon={isFavorite ? 'heart' : 'heart-outline'}
            label={isFavorite ? t('Remove the artist from favorites') : t('Add the artist to favorites')}
            active={isFavorite}
            onClick={(event) => toggleArtistFavorite(artist, event.currentTarget)}
          />
          <ArtistMenu artist={artist} />
        </div>
      </DetailHeader>

      <div className="page-quicklinks">
        <Button text={t('View discography')} variant="secondary" onClick={() => scrollToSection('artist-discography')} />
      </div>

      <div className="page-section">
        <ExternalLinks links={links} />
      </div>

      <section className="page-section">
        <Text text={t('Favorite songs ({count})', { count: favoriteSongs.length })} variant="section" />
        <TrackList
          songs={favoriteSongs}
          lead="cover"
          showAlbum
          emptyMessage={t("You haven't added any songs by this artist to your favorites. Press the heart on any track.")}
          {...listPropsFor(favoriteSongs)}
        />
      </section>

      <section className="page-section" id="artist-discography">
        <Text text={t('Albums')} variant="section" />
        <CardGrid items={albums} onPlayItem={playItem} emptyMessage={t('This artist has no full albums.')} />
      </section>

      {smallReleases.length > 0 && (
        <section className="page-section">
          <Text text={t('Singles and EPs')} variant="section" />
          <CardGrid items={smallReleases} onPlayItem={playItem} />
        </section>
      )}
    </section>
  );
}

export default ArtistPage;
