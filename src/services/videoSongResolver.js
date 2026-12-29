import { searchSongs } from './musicService.js';
import { findVideo } from '../utils/musicVideoMatching.js';
import { readStoredSettings } from '../utils/settingsStorage.js';

// Finds the Navidrome song for a video by title, and checks that matching it back returns that same file.
// Results are kept in memory for the session.
const cache = new Map();

export const resolveVideoSong = (index, entry) => {
  if (!cache.has(entry.url)) {
    const mode = readStoredSettings().videoMatching;
    const matches = (songs) => songs.find((song) => findVideo(index, song, mode)?.url === entry.url) ?? null;
    cache.set(
      entry.url,
      searchSongs(entry.title, 25)
        .then((songs) => matches(songs) ?? searchSongs(`${entry.artist} ${entry.title}`, 25).then(matches))
        .catch(() => null),
    );
  }
  return cache.get(entry.url);
};

export const clearVideoSongCache = () => cache.clear();
