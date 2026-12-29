// Data shared by several home sections. It goes through the react-query cache, so ten sections
// asking for it still make a single request.
import { queryClient } from './queryClient.js';
import { shuffleArray } from '../utils/shuffle.js';
import {
  getAlbumList,
  getGenres,
  getRandomSongs,
  getRecentlyPlayedSongs,
  getStarredSongs,
  getTopSongs,
} from './musicService.js';

const cached = (key, fetchData) => queryClient.fetchQuery({ queryKey: ['library', key], queryFn: fetchData });

// Random values shared across feed sections (e.g. the base album order for "Because you listened to").
// They are cached so two sections don't repeat an item, and redrawn on reload.
// With caching off they are still kept for 30 s, to keep sections that load together coordinated.
const cachedFeed = (key, fetchData) => {
  const defaultStaleTime = queryClient.getDefaultOptions().queries?.staleTime ?? 0;
  return queryClient.fetchQuery({
    queryKey: ['feed', key],
    queryFn: fetchData,
    staleTime: Math.max(typeof defaultStaleTime === 'number' ? defaultStaleTime : 0, 30_000),
  });
};

export const loadTopSongs = () => cached('top-songs', () => getTopSongs(100).catch(() => []));
export const loadStarredSongs = () => cached('starred-songs', getStarredSongs);
export const loadGenres = () => cached('genres', getGenres);

// "recent" needs play history; until there is some, use the newest albums
export const loadRecentAlbums = () =>
  cached('recent-albums', async () => {
    const recent = await getAlbumList('recent', 24);
    return recent.length > 0 ? recent : getAlbumList('newest', 24);
  });

// Recently played albums in random order, different on every reload
export const loadShuffledRecentAlbums = () =>
  cachedFeed('shuffled-recent-albums', async () => shuffleArray(await loadRecentAlbums()));

export const loadShuffledGenreNames = (rankedNames) =>
  cachedFeed('shuffled-genres', async () => {
    // The top genres still take priority, but their order changes on every reload
    const head = shuffleArray(rankedNames.slice(0, 8));
    return [...head, ...shuffleArray(rankedNames.slice(8))];
  });

export const loadShuffledDecades = (decades) =>
  cachedFeed('shuffled-decades', async () => shuffleArray(decades));

// How many songs of a random sample belong to each year, so only years present in the library are offered.
// Cached, so several sections share one request.
export const loadYearCounts = () =>
  cached('year-counts', async () => {
    const sample = await getRandomSongs(500).catch(() => []);
    const counts = new Map();
    sample.forEach((song) => {
      if (song.year) counts.set(song.year, (counts.get(song.year) ?? 0) + 1);
    });
    return [...counts.entries()];
  });

export const loadRecentlyPlayedSongs = () =>
  cached('recently-played-songs', () => getRecentlyPlayedSongs(100).catch(() => []));

// Shuffled list shared between sections so they don't repeat items (redrawn on reload)
export const loadShuffled = (key, list) => cachedFeed(`shuffled-${key}`, async () => shuffleArray(list));
export const loadShuffledTopSongs = async () => loadShuffled('top-songs', await loadTopSongs());
