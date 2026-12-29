import { ACTIVITY_KEY, HISTORY_KEY, readAccountJson, writeAccountJson } from './accountStorage.js';

// This app's listening history, per account and only on this device. The server just keeps the play count and last
// play date of each song, so every play is logged here for the date-based Wrapped (at the halfway point,
// like the server's own counter).
//
// Compact entry format:
//   { s: id, t: title, a: artist, ai: artistId, b: album, bi: albumId, g: genre, y: year, d: seconds, ts: date }

export const MAX_ENTRIES = 10000; // ~1.5 MB at most; the oldest entries are dropped past the limit

export const readHistory = () => {
  const stored = readAccountJson(HISTORY_KEY);
  return Array.isArray(stored) ? stored : [];
};

export const recordPlay = (track) => {
  if (!track?.id) return;
  const entry = {
    s: track.id,
    t: track.title ?? '',
    a: track.artist ?? '',
    ai: track.artistId ?? null,
    b: track.album ?? '',
    bi: track.albumId ?? null,
    g: track.genre ?? null,
    y: track.year ?? null,
    d: Math.round(track.duration ?? 0),
    ts: Date.now(),
  };
  const history = readHistory();
  history.push(entry);
  writeAccountJson(HISTORY_KEY, history.length > MAX_ENTRIES ? history.slice(-MAX_ENTRIES) : history);
};

// Converts entries to the common statistics format (one row per play)
export const historyToPlays = (entries) =>
  entries.map((entry) => ({
    id: entry.s,
    title: entry.t,
    artist: entry.a,
    artistId: entry.ai,
    album: entry.b,
    albumId: entry.bi,
    genre: entry.g,
    year: entry.y,
    duration: entry.d,
    count: 1,
    timestamp: entry.ts,
  }));

/* Playlists played */
// The server doesn't count playlist plays, so they are logged here.

export const MAX_ACTIVITY = 500;

export const readPlaylistActivity = () => {
  const stored = readAccountJson(ACTIVITY_KEY);
  return Array.isArray(stored) ? stored : [];
};

export const recordPlaylistPlay = (playlist) => {
  if (!playlist?.id) return;
  const activity = readPlaylistActivity();
  activity.push({ id: playlist.id, name: playlist.name ?? playlist.title ?? '', ts: Date.now() });
  writeAccountJson(ACTIVITY_KEY, activity.slice(-MAX_ACTIVITY));
};

/* History queries */

const DAY_MS = 24 * 60 * 60 * 1000;

// Entries from the last N days
export const historySince = (days) => {
  const limit = Date.now() - days * DAY_MS;
  return readHistory().filter((entry) => entry.ts >= limit);
};

// Converts entries to Subsonic-like songs sorted by plays (ties: most recent first)
export const rankHistorySongs = (entries) => {
  const songs = new Map();
  entries.forEach((entry) => {
    const song = songs.get(entry.s) ?? {
      id: entry.s,
      title: entry.t,
      artist: entry.a,
      artistId: entry.ai,
      album: entry.b,
      albumId: entry.bi,
      genre: entry.g,
      year: entry.y,
      duration: entry.d,
      playCount: 0,
      lastPlayed: 0,
    };
    song.playCount += 1;
    song.lastPlayed = Math.max(song.lastPlayed, entry.ts);
    songs.set(entry.s, song);
  });
  return [...songs.values()].sort((a, b) => b.playCount - a.playCount || b.lastPlayed - a.lastPlayed);
};
