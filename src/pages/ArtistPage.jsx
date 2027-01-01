import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import Button from '../Components/Atoms/generalbutton.jsx';
import CoverImage from '../Components/Atoms/generalImage.jsx';
import Text from '../Components/Atoms/generalText.jsx';
import LazyImage from '../Components/Atoms/generalLazyImage.jsx';
import IconButton from '../Components/Atoms/generalIconButton.jsx';
import ArtistMenu from '../Components/Molecules/ArtistMenu.jsx';
import DetailHeader from '../Components/Molecules/DetailHeader.jsx';
import PlaybackActions from '../Components/Molecules/PlaybackActions.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import GenresBar from '../Components/Molecules/GenresBar.jsx';
import LoadingView from '../Components/Molecules/LoadingView.jsx';
import SectionFrame from '../Components/Molecules/SectionFrame.jsx';
import { ArtistAbout, ArtistGallery, ArtistVideos } from '../Components/Organisms/ArtistSections.jsx';
import ArtistEditor from '../Components/Organisms/ArtistEditor.jsx';
import TrackList from '../Components/Organisms/TrackList.jsx';
import CardGrid from '../Components/Organisms/CardGrid.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { useFavorites } from '../hooks/useFavorites.js';
import { useSongList } from '../hooks/useSongList.js';
import { usePlayer } from '../hooks/usePlayer.js';
import { useVideoLibrary } from '../hooks/useVideoLibrary.js';
import { getCoverArtUrl } from '../services/subsonicClient.js';
import { getArtistPage, getArtists } from '../services/musicService.js';
import { queryClient } from '../services/queryClient.js';
import { getFunctionId } from '../utils/functionId.js';
import { getArtistPhotoUrl, mapAlbumToCard } from '../utils/mappers.js';
import { isFullAlbum, isSmallRelease } from '../utils/releaseKind.js';
import { buildArtistLinks } from '../utils/externalLinks.js';
import { plural, t } from '../i18n/index.js';

// File names can't have every character, so names are compared without them: "AC/DC" is also "AC_DC"
const plainName = (name) => (name ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') || name;

// Videos of the songs of the artist, and the ones in a folder with any of its names
const videosOf = (entries, names, songs) => {
  const plainNames = new Set(names.map(plainName));
  const songIds = new Set(songs.map((song) => song.id));
  return entries.filter((entry) => entry.songs.some((id) => songIds.has(id)) || (entry.artist && plainNames.has(plainName(entry.artist))));
};

// Other names move albums and songs between artists, so everything is asked for again
const refreshArtists = (hasNewNames) => {
  if (hasNewNames) queryClient.invalidateQueries();
  else for (const loader of [getArtists, getArtistPage]) queryClient.invalidateQueries({ queryKey: [getFunctionId(loader)] });
};

function ArtistPage() {
  const { artistId } = useParams();
  const { data, isLoading, error } = useRemoteData(getArtistPage, artistId);
  const { playItem } = usePlayer();
  const { toTracks, listPropsFor } = useSongList();
  const { isArtistFavorite, toggleArtistFavorite } = useFavorites();
  const { index } = useVideoLibrary();
  const { isServerAdmin } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  // The section is in the address, so it survives a reload
  const [searchParams, setSearchParams] = useSearchParams();

  if (isLoading) return <LoadingView shape="detail" label={t('Loading the artist')} />;
  if (error || !data?.artist) return <EmptyState message={t("The artist couldn't be loaded.")} mood="offline" />;

  const { artist, profile, songs } = data;
  const releases = artist.album ?? [];
  const albums = releases.filter(isFullAlbum).map(mapAlbumToCard);
  const smallReleases = releases.filter(isSmallRelease).map(mapAlbumToCard);
  const isFavorite = isArtistFavorite(artist);
  const favoriteSongs = songs.filter((song) => Boolean(song.starred));

  const searchLinks = buildArtistLinks({ name: artist.name, musicBrainzId: artist.musicBrainzId ?? profile?.musicBrainzId });
  const links = [...(profile?.links ?? []).map((link) => ({ ...link, id: link.url })), ...searchLinks];
  const videos = videosOf(index?.entries ?? [], [artist.name, ...(profile?.aliases ?? [])], songs);
  const gallery = profile?.gallery ?? [];

  const sections = [
    { id: 'music', label: t('Music') },
    videos.length > 0 && { id: 'videos', label: t('Videos') },
    gallery.length > 0 && { id: 'photos', label: t('Photos') },
    { id: 'about', label: t('About') },
  ].filter(Boolean);
  const asked = searchParams.get('section');
  const section = sections.some(({ id }) => id === asked) ? asked : 'music';

  return (
    <section>
      {profile?.banner && <LazyImage className="artist-banner" src={getCoverArtUrl(profile.banner.cover, 1200)} />}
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
        heading={
          profile?.logo && (
            <h1 className="artist-name">
              <img className="artist-logo" src={getCoverArtUrl(profile.logo.cover)} alt={artist.name} />
            </h1>
          )
        }
        meta={
          <Text
            text={`${plural(releases.length, '{count} album', '{count} albums')} • ${plural(songs.length, '{count} track', '{count} tracks')}`}
          />
        }
      >
        <PlaybackActions tracks={toTracks(songs)} hasMenu />
        {isServerAdmin && profile && <Button text={t('Edit')} icon="edit" onClick={() => setIsEditing(true)} />}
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

      <SectionFrame
        page="artist"
        menu={
          <GenresBar
            chips={sections}
            activeId={section}
            onSelect={(id) => setSearchParams(id && id !== 'music' ? { section: id } : {}, { replace: true })}
            wraps
            ariaLabel={t('Sections of the artist')}
          />
        }
      >
        {section === 'videos' && <ArtistVideos songs={songs} videos={videos} />}
        {section === 'photos' && <ArtistGallery name={artist.name} images={gallery} />}
        {section === 'about' && <ArtistAbout profile={profile} links={links} />}
        {section === 'music' && (
          <>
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

            {albums.length > 0 && (
              <section className="page-section">
                <Text text={t('Albums')} variant="section" />
                <CardGrid items={albums} onPlayItem={playItem} />
              </section>
            )}

            {smallReleases.length > 0 && (
              <section className="page-section">
                <Text text={t('Singles and EPs')} variant="section" />
                <CardGrid items={smallReleases} onPlayItem={playItem} />
              </section>
            )}
          </>
        )}
      </SectionFrame>

      {isEditing && <ArtistEditor artist={artist} profile={profile} onSaved={refreshArtists} onClose={() => setIsEditing(false)} />}
    </section>
  );
}

export default ArtistPage;
