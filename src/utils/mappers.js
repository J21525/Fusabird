import { getCoverArtUrl } from '../services/subsonicClient';
import { plural, t } from '../i18n/index.js';

// Songs use their album's cover ("al-" is the server's album prefix)
export const getSongCoverUrl = (song, size) => getCoverArtUrl(`al-${song.albumId}`, size);

// Artist photo ("ar-" is the server's artist prefix)
export const getArtistPhotoUrl = (artist, size = 300) =>
  getCoverArtUrl(artist.coverArt ?? `ar-${artist.id}`, size);

export const getAlbumCoverUrl = (album, size = 400) => getCoverArtUrl(album.coverArt, size);

// Works with songs from both APIs (Subsonic and native)
export const mapSongToTrack = (song) => ({
  id: song.id,
  albumId: song.albumId,
  artistId: song.artistId,
  title: song.title,
  artist: song.artist,
  album: song.album,
  duration: song.duration,
  coverUrl: getSongCoverUrl(song, 300),
  // Extra data for the now-playing screen
  year: song.year || null,
  genre: song.genre ?? song.genres?.[0]?.name ?? null,
  suffix: song.suffix ?? null,
  bitRate: song.bitRate ?? null,
  starred: Boolean(song.starred),
  playCount: song.playCount ?? null,
  trackNumber: song.trackNumber ?? song.track ?? null,
});

export const mapSongToCard = (song) => ({
  id: song.id,
  kind: 'song',
  variant: 'song',
  title: song.title,
  cover: getSongCoverUrl(song, 400),
  titleTo: song.albumId ? `/album/${song.albumId}` : undefined,
  artist: song.artistId ? { id: song.artistId, name: song.artist } : null,
  subtitle: song.artist,
  subtitleSuffix: song.playCount
    ? () => ` - ${plural(song.playCount, '{count} play', '{count} plays')}`
    : ` - ${song.album}`,
  track: mapSongToTrack(song),
});

// Wide card with a frame of the video. entry: from the video catalog
export const mapVideoToCard = (song, entry) => ({
  ...mapSongToCard(song),
  variant: 'video',
  cover: getSongCoverUrl(song, 640),
  video: entry,
  previewVideo: true,
});

export const mapAlbumToCard = (album) => ({
  id: album.id,
  kind: 'album',
  variant: 'album',
  title: album.name,
  cover: getAlbumCoverUrl(album),
  titleTo: `/album/${album.id}`,
  artist: album.artistId ? { id: album.artistId, name: album.artist } : null,
  subtitle: album.artist,
  subtitlePrefix: () => `${t('Album')} - `,
  album: { id: album.id, name: album.name, artistId: album.artistId, starred: album.starred },
});

export const mapPlaylistToCard = (playlist) => ({
  id: playlist.id,
  kind: 'playlist',
  variant: 'album',
  title: playlist.name,
  cover: getCoverArtUrl(playlist.coverArt ?? `pl-${playlist.id}`, 400),
  titleTo: `/playlist/${playlist.id}`,
  subtitle: () => `${playlist.isOwner === false ? t('By {name}', { name: playlist.owner }) : playlist.isSmart ? t('Smart playlist') : t('Playlist')} - ${plural(playlist.songCount ?? 0, '{count} song', '{count} songs')}`,
  playlist: { id: playlist.id, name: playlist.name, owner: playlist.owner, songCount: playlist.songCount },
});
