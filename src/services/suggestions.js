import { getRandomSongs, getSimilarSongs, getSongsByGenre } from './musicService.js';
import { shuffleArray } from '../utils/shuffle.js';

const QUEUE_SIZE = 30;

const uniqueById = (songs) => {
  const seen = new Set();
  return songs.filter((song) => !seen.has(song.id) && seen.add(song.id));
};

// Queue suggested from the current song: similar songs reported by the server first, then songs in the same
// genre and, to fill up, some random ones.
// track: { id, genre }
export const loadSuggestedQueue = async ({ id, genre }) => {
  const [similar, sameGenre, random] = await Promise.all([
    getSimilarSongs(id, QUEUE_SIZE).catch(() => []),
    genre ? getSongsByGenre(genre, 100).catch(() => []) : [],
    getRandomSongs(QUEUE_SIZE).catch(() => []),
  ]);

  return uniqueById([...similar, ...shuffleArray(sameGenre), ...shuffleArray(random)])
    .filter((song) => song.id !== id)
    .slice(0, QUEUE_SIZE);
};
