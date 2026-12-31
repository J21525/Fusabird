import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Text from '../Components/Atoms/generalText.jsx';
import Button from '../Components/Atoms/generalbutton.jsx';
import GenresBar from '../Components/Molecules/GenresBar.jsx';
import SectionFrame from '../Components/Molecules/SectionFrame.jsx';
import TopResultCard from '../Components/Molecules/TopResultCard.jsx';
import ArtistCard from '../Components/Molecules/ArtistCard.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import LoadingView from '../Components/Molecules/LoadingView.jsx';
import TrackList from '../Components/Organisms/TrackList.jsx';
import CardGrid from '../Components/Organisms/CardGrid.jsx';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { useSongList } from '../hooks/useSongList.js';
import { usePlayer } from '../hooks/usePlayer.js';
import { searchLibrary } from '../services/musicService.js';
import {
  getAlbumCoverUrl,
  getArtistPhotoUrl,
  getSongCoverUrl,
  mapAlbumToCard,
  mapPlaylistToCard,
} from '../utils/mappers.js';
import { isFullAlbum, isSmallRelease } from '../utils/releaseKind.js';
import { formatTime } from '../utils/formatTime.js';
import { localized, t } from '../i18n/index.js';

const FILTERS = localized(() => [
  { id: 'songs', label: t('Songs') },
  { id: 'albums', label: t('Albums') },
  { id: 'singles', label: t('Singles and EPs') },
  { id: 'artists', label: t('Artists') },
  { id: 'playlists', label: t('Playlists') },
]);

const PREVIEW_COUNT = 6; // items shown per type when no filter is active

// Picks the top result: first anything that starts with the query, then the first match available
const pickTopResult = ({ artists, albums, songs }, query) => {
  const lower = query.toLowerCase();
  const startsWithQuery = (name) => name?.toLowerCase().startsWith(lower);

  if (artists[0] && startsWithQuery(artists[0].name)) return { type: 'artist', item: artists[0] };
  if (albums[0] && startsWithQuery(albums[0].name)) return { type: 'album', item: albums[0] };
  if (songs[0] && startsWithQuery(songs[0].title)) return { type: 'song', item: songs[0] };
  if (songs[0]) return { type: 'song', item: songs[0] };
  if (albums[0]) return { type: 'album', item: albums[0] };
  if (artists[0]) return { type: 'artist', item: artists[0] };
  return null;
};

function SearchPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const query = (searchParams.get('q') ?? '').trim();

  const { data, isLoading, error } = useRemoteData(searchLibrary, query);
  const [filter, setFilter] = useState(null); // null = everything
  const { playItem } = usePlayer();
  const { listPropsFor, playAll } = useSongList();
  const searchListProps = listPropsFor(data?.songs ?? []);

  if (!query) return <EmptyState message={t('Type something in the search bar to find music.')} mood="searching" />;
  if (isLoading) return <LoadingView shape="cards" label={t('Searching for {query}', { query })} />;
  if (error || !data) return <EmptyState message={t("The search couldn't be completed. Check that your server is on, then try again.")} mood="offline" />;

  const albums = data.albums.filter(isFullAlbum);
  const singles = data.albums.filter(isSmallRelease);
  const total = data.songs.length + data.albums.length + data.artists.length + data.playlists.length;

  if (total === 0) return <EmptyState message={t('Nothing in your library matches “{query}”. Check the spelling or try fewer words.', { query })} mood="searching" />;

  const show = (type) => filter === null || filter === type;
  const limit = (list) => (filter === null ? list.slice(0, PREVIEW_COUNT) : list);

  const top = filter === null ? pickTopResult(data, query) : null;

  const renderTopResult = () => {
    if (!top) return null;

    if (top.type === 'song') {
      const song = top.item;
      return (
        <TopResultCard
          cover={getSongCoverUrl(song, 200)}
          title={song.title}
          subtitle={`${t('Song')} • ${song.artist} • ${formatTime(song.duration)}`}
        >
          <Button text={t('Play')} variant="primary" icon="play" onClick={() => playAll([song])} />
        </TopResultCard>
      );
    }
    if (top.type === 'album') {
      const album = top.item;
      return (
        <TopResultCard
          cover={getAlbumCoverUrl(album, 200)}
          title={album.name}
          subtitle={`${t('Album')} • ${album.artist}`}
        >
          <Button text={t('Play')} variant="primary" icon="play" onClick={() => playItem(mapAlbumToCard(album))} />
          <Button text={t('View album')} variant="secondary" onClick={() => navigate(`/album/${album.id}`)} />
        </TopResultCard>
      );
    }
    const artist = top.item;
    return (
      <TopResultCard
        cover={getArtistPhotoUrl(artist, 200)}
        coverShape="round"
        title={artist.name}
        subtitle={t('Artist')}
      >
        <Button text={t('View artist')} variant="primary" onClick={() => navigate(`/artist/${artist.id}`)} />
      </TopResultCard>
    );
  };

  return (
    <section>
      <div className="page-title">
        <Text text={t('Results for “{query}”', { query })} variant="page" />
      </div>

      <SectionFrame
        page="search"
        menu={<GenresBar chips={FILTERS} activeId={filter} onSelect={setFilter} wraps ariaLabel={t('Filter results')} />}
      >
        {top && <div className="search-top">{renderTopResult()}</div>}

        {show('songs') && data.songs.length > 0 && (
          <section className="page-section">
            <Text text={t('Songs')} variant="section" />
            <TrackList
              songs={limit(data.songs)}
              lead="cover"
              showAlbum
              showToolbar={false}
              {...searchListProps}
              // The queue is built from every result, even though only some are shown here
              onPlaySong={(index) => searchListProps.onPlaySong(index)}
            />
          </section>
        )}

        {show('albums') && albums.length > 0 && (
          <section className="page-section">
            <Text text={t('Albums')} variant="section" />
            <CardGrid items={limit(albums).map(mapAlbumToCard)} onPlayItem={playItem} />
          </section>
        )}

        {show('singles') && singles.length > 0 && (
          <section className="page-section">
            <Text text={t('Singles and EPs')} variant="section" />
            <CardGrid items={limit(singles).map(mapAlbumToCard)} onPlayItem={playItem} />
          </section>
        )}

        {show('artists') && data.artists.length > 0 && (
          <section className="page-section">
            <Text text={t('Artists')} variant="section" />
            <div className="grid-artists">
              {limit(data.artists).map((artist) => (
                <ArtistCard key={artist.id} artist={artist} />
              ))}
            </div>
          </section>
        )}

        {show('playlists') && data.playlists.length > 0 && (
          <section className="page-section">
            <Text text={t('Playlists')} variant="section" />
            <CardGrid items={limit(data.playlists).map(mapPlaylistToCard)} onPlayItem={playItem} />
          </section>
        )}
      </SectionFrame>
    </section>
  );
}

export default SearchPage;
