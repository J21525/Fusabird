import { apiClient } from './apiClient.js';
import { getStarredSongs } from './musicService.js';
import { getPlaylists } from './playlistService.js';
import { readHistory, historyToPlays } from '../utils/listeningHistory.js';
import { summarizePlays } from '../utils/statsAggregation.js';

const SONG_PAGE_SIZE = 500;
const MAX_SONG_PAGES = 20; // up to 10,000 played songs

/* User statistics */

// Songs with at least one play, most played first (native API: per-user counter)
export const fetchPlayedSongs = async () => {
  const played = [];
  for (let page = 0; page < MAX_SONG_PAGES; page += 1) {
    const { data } = await apiClient.get('/song', {
      params: { _start: page * SONG_PAGE_SIZE, _end: (page + 1) * SONG_PAGE_SIZE, _sort: 'playCount', _order: 'DESC' },
    });
    const batch = data.filter((song) => song.playCount > 0);
    played.push(...batch);
    if (batch.length < SONG_PAGE_SIZE) break;
  }
  return played;
};

const songToPlay = (song) => ({
  id: song.id,
  title: song.title,
  artist: song.artist,
  artistId: song.artistId,
  album: song.album,
  albumId: song.albumId,
  genre: song.genre ?? song.genres?.[0]?.name ?? null,
  year: song.year || null,
  duration: song.duration ?? 0,
  count: song.playCount ?? 0,
  timestamp: song.playDate ? Date.parse(song.playDate) || null : null,
});

// All-time figures: what the server has counted for this account, plus the dated plays
export const loadUserStats = async () => {
  const [playedSongs, starred, playlists] = await Promise.all([
    fetchPlayedSongs(),
    getStarredSongs().catch(() => []),
    getPlaylists().catch(() => []),
  ]);

  const summary = summarizePlays(playedSongs.map(songToPlay), 10);
  return {
    ...summary,
    starredCount: starred.length,
    playlistCount: playlists.length,
    trackedPlays: readHistory().length,
  };
};

/* Wrapped */

// Plays for the Wrapped, depending on the chosen source:
//  - 'page'      the dated plays of every device (exact, but only since they are kept)
//  - 'server' the server's counters for the user. "All time" uses the full counts; a specific period is approximate,
//                since each song counts once, by its last play date
export const loadWrappedPlays = async ({ from, to, source, isAll }) => {
  const inRange = (timestamp) => timestamp && timestamp >= from && timestamp <= to;

  if (source === 'page') {
    const plays = historyToPlays(readHistory()).filter((play) => (isAll ? true : inRange(play.timestamp)));
    return { plays, source: 'page' };
  }

  const played = (await fetchPlayedSongs()).map(songToPlay);
  if (isAll) return { plays: played, source: 'server' };
  return {
    plays: played.filter((play) => inRange(play.timestamp)).map((play) => ({ ...play, count: 1 })),
    source: 'server-approx',
  };
};
