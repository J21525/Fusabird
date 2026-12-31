import { subsonicClient } from './subsonicClient';
import { apiClient } from './apiClient';

// Every Subsonic response is wrapped in "subsonic-response"
const unwrap = (data) => {
  const response = data['subsonic-response'];
  if (response.status !== 'ok') {
    throw new Error(response.error?.message ?? 'The server request failed');
  }
  return response;
};

/* Albums */

export const getAlbumList = async (type = 'recent', size = 12, offset = 0, extraParams = {}) => {
  const { data } = await subsonicClient.get('/getAlbumList2', {
    params: { type, size, offset, ...extraParams },
  });
  return unwrap(data).albumList2?.album ?? [];
};

export const getAlbumDetails = async (albumId) => {
  const { data } = await subsonicClient.get('/getAlbum', { params: { id: albumId } });
  return unwrap(data).album; // includes album.song[]
};

export const getAlbumTracks = async (albumId) => {
  const album = await getAlbumDetails(albumId);
  return album?.song ?? [];
};

/* Artists */

export const getArtists = async () => {
  const { data } = await subsonicClient.get('/getArtists');
  const indexes = unwrap(data).artists?.index ?? [];
  return indexes.flatMap((index) => index.artist ?? []);
};

export const getArtistDetails = async (artistId) => {
  const { data } = await subsonicClient.get('/getArtist', { params: { id: artistId } });
  return unwrap(data).artist; // includes artist.album[]
};

export const getArtistInfo = async (artistId) => {
  const { data } = await subsonicClient.get('/getArtistInfo2', { params: { id: artistId } });
  return unwrap(data).artistInfo2 ?? {};
};

// The songs of every album of an artist
export const getArtistTracks = async (artistId) => {
  const albums = (await getArtistDetails(artistId))?.album ?? [];
  return (await Promise.all(albums.map((album) => getAlbumTracks(album.id)))).flat();
};

// Everything the artist page needs, in parallel
export const getArtistPage = async (artistId) => {
  const artist = await getArtistDetails(artistId);
  const albums = artist?.album ?? [];

  const [info, albumsWithSongs] = await Promise.all([
    getArtistInfo(artistId).catch(() => ({})), // extra info is optional
    Promise.all(albums.map((album) => getAlbumDetails(album.id).catch(() => null))),
  ]);

  const songs = albumsWithSongs.flatMap((album) => album?.song ?? []);
  return { artist, info, songs };
};

/* Songs */

// extraParams accepts { genre, fromYear, toYear }, which the server uses to filter the random songs
export const getRandomSongs = async (size = 12, extraParams = {}) => {
  const { data } = await subsonicClient.get('/getRandomSongs', { params: { size, ...extraParams } });
  return unwrap(data).randomSongs?.song ?? [];
};

// Songs by play count (native API)
export const getTopSongs = async (size = 20) => {
  const { data } = await apiClient.get('/song', {
    params: { _start: 0, _end: size, _sort: 'playCount', _order: 'DESC' },
  });
  return data.filter((song) => song.playCount > 0);
};

// All tracks, paginated and sorted by title (native API)
export const getAllSongs = async (offset = 0, size = 60) => {
  const { data } = await apiClient.get('/song', {
    params: { _start: offset, _end: offset + size, _sort: 'title', _order: 'ASC' },
  });
  return data;
};

// Songs only (used to look up covers, remixes, live versions...)
export const getSong = async (id) => {
  const { data } = await subsonicClient.get('/getSong', { params: { id } });
  return unwrap(data).song;
};

export const searchSongs = async (query, count = 60) => {
  const { data } = await subsonicClient.get('/search3', {
    params: { query, songCount: count, albumCount: 0, artistCount: 0 },
  });
  return unwrap(data).searchResult3?.song ?? [];
};

// This user's most recently played songs (native API, sorted by last play date)
export const getRecentlyPlayedSongs = async (size = 60) => {
  const { data } = await apiClient.get('/song', {
    params: { _start: 0, _end: size, _sort: 'playDate', _order: 'DESC' },
  });
  return data.filter((song) => song.playCount > 0 && song.playDate && !song.playDate.startsWith('0001'));
};

// Songs similar to a given one (the server resolves them through its agents, such as Last.fm).
// May be empty if the server doesn't have that information.
export const getSimilarSongs = async (songId, count = 30) => {
  const { data } = await subsonicClient.get('/getSimilarSongs2', { params: { id: songId, count } });
  return unwrap(data).similarSongs2?.song ?? [];
};

// Full track record. The native API returns everything (path, format, ReplayGain, tags...);
// if it fails, fall back to the Subsonic API, which has fewer fields.
export const getSongDetails = async (songId) => {
  try {
    const { data } = await apiClient.get(`/song/${songId}`);
    return data;
  } catch {
    const { data } = await subsonicClient.get('/getSong', { params: { id: songId } });
    return unwrap(data).song;
  }
};

export const getStarredSongs = async () => {
  const { data } = await subsonicClient.get('/getStarred2');
  return unwrap(data).starred2?.song ?? [];
};

export const starSong = async (songId) => {
  await subsonicClient.get('/star', { params: { id: songId } });
};

export const setAlbumStarred = async (albumId, isStarred) => {
  await subsonicClient.get(isStarred ? '/star' : '/unstar', { params: { albumId } });
};

export const setArtistStarred = async (artistId, isStarred) => {
  const { data } = await subsonicClient.get(isStarred ? '/star' : '/unstar', { params: { artistId } });
  unwrap(data);
};

export const unstarSong = async (songId) => {
  await subsonicClient.get('/unstar', { params: { id: songId } });
};

// Tells the server a song was played: bumps its play count and adds it to the listening history with that date
export const scrobbleSong = async (songId, playedAt) => {
  try {
    await subsonicClient.get('/scrobble', { params: { id: songId, time: playedAt, submission: true } });
  } catch (error) {
    console.error('Scrobble failed', error);
  }
};

/* Genres */

export const getGenres = async () => {
  const { data } = await subsonicClient.get('/getGenres');
  const genres = unwrap(data).genres?.genre ?? [];
  return [...genres].sort((a, b) => (b.songCount ?? 0) - (a.songCount ?? 0));
};

export const getSongsByGenre = async (genre, count = 500) => {
  const { data } = await subsonicClient.get('/getSongsByGenre', {
    params: { genre, count },
  });
  return unwrap(data).songsByGenre?.song ?? [];
};

/* Playlists */

export const getPlaylists = async () => {
  const { data } = await subsonicClient.get('/getPlaylists');
  return unwrap(data).playlists?.playlist ?? [];
};

export const getPlaylistDetails = async (playlistId) => {
  const { data } = await subsonicClient.get('/getPlaylist', { params: { id: playlistId } });
  return unwrap(data).playlist; // includes playlist.entry[]
};

export const getPlaylistTracks = async (playlistId) => {
  const playlist = await getPlaylistDetails(playlistId);
  return playlist?.entry ?? [];
};

// Creates an empty playlist and returns it
export const createPlaylist = async (name) => {
  const { data } = await subsonicClient.get('/createPlaylist', { params: { name } });
  return unwrap(data).playlist;
};

export const deletePlaylist = async (playlistId) => {
  const { data } = await subsonicClient.get('/deletePlaylist', { params: { id: playlistId } });
  unwrap(data);
};

// The ids go in the body because an album may not fit in the address
export const addSongsToPlaylist = async (playlistId, songIds) => {
  const body = new URLSearchParams(songIds.map((id) => ['songIdToAdd', id]));
  const { data } = await subsonicClient.post('/updatePlaylist', body, { params: { playlistId } });
  unwrap(data);
};

export const removeSongFromPlaylist = async (playlistId, songIndex) => {
  await subsonicClient.get('/updatePlaylist', {
    params: { playlistId, songIndexToRemove: songIndex },
  });
};

// Replaces every song of the playlist. The ids go in the body because a long playlist doesn't fit in the address
const replacePlaylistSongs = async (playlistId, songIds) => {
  const body = new URLSearchParams(songIds.map((id) => ['songId', id]));
  const { data } = await subsonicClient.post('/createPlaylist', body, { params: { playlistId } });
  unwrap(data);
};

// Puts a song back in its place. The playlist is read again so newer changes aren't lost.
export const insertSongInPlaylist = async (playlistId, songId, index) => {
  const playlist = await getPlaylistDetails(playlistId);
  if (!playlist) throw new Error('The playlist could not be read');
  const songIds = (playlist.entry ?? []).map((song) => song.id);
  songIds.splice(index, 0, songId);
  await replacePlaylistSongs(playlistId, songIds);
};

/* Search */

export const searchLibrary = async (query) => {
  const text = (query ?? '').trim();
  if (!text) return { songs: [], albums: [], artists: [], playlists: [] };

  const [searchResponse, playlists] = await Promise.all([
    subsonicClient.get('/search3', {
      params: { query: text, artistCount: 12, albumCount: 30, songCount: 40 },
    }),
    getPlaylists().catch(() => []),
  ]);

  const result = unwrap(searchResponse.data).searchResult3 ?? {};
  const lowerText = text.toLowerCase();

  return {
    songs: result.song ?? [],
    albums: result.album ?? [],
    artists: result.artist ?? [],
    // search3 doesn't cover playlists, so filter them by name
    playlists: playlists.filter((playlist) => playlist.name?.toLowerCase().includes(lowerText)),
  };
};

/* Lyrics */

// Prefer synced lyrics when available
export const getLyrics = async (songId) => {
  const { data } = await subsonicClient.get('/getLyricsBySongId', { params: { id: songId } });
  const options = unwrap(data).lyricsList?.structuredLyrics ?? [];
  const best = options.find((option) => option.synced) ?? options[0];
  if (!best) return null;
  return {
    isSynced: Boolean(best.synced),
    lines: (best.line ?? []).map((line) => ({ startMs: line.start ?? 0, text: line.value })),
  };
};
