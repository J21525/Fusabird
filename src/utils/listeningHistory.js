import { ACTIVITY_KEY, HISTORY_KEY, readAccountJson, writeAccountJson } from './accountStorage.js';

// Copy of the account's listening history. The server has the plays of every device (see historySync.js); this copy
// lets the app read them at once and offline. A play counts at the halfway point.
//
// Compact entry format:
//   { s: id, t: title, a: artist, ai: artistId, b: album, bi: albumId, g: genre, y: year, d: seconds, ts: date,
//     n: id of the play on the server, x: 1 if the server doesn't have that song, so it only counts here }

export const MAX_ENTRIES = 10000; // ~1.5 MB at most; the oldest entries are dropped past the limit

export const readHistory = () => {
  const stored = readAccountJson(HISTORY_KEY);
  return Array.isArray(stored) ? stored : [];
};

// Returns its date, which identifies the play on the server too
export const recordPlay = (track) => {
  if (!track?.id) return undefined;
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
  return entry.ts;
};

/* Merging with the server */

const SAME_PLAY_MS = 90_000; // like the server
const JUST_PLAYED_MS = 60_000;

export const playKey = (entry) => `${entry.s}:${entry.ts}`;

// Whether the server may lack this play. The latest ones are left out: their scrobble may still be on its way.
export const isPending = (entry, now = Date.now()) => !entry.n && !entry.x && entry.ts < now - JUST_PLAYED_MS;

// `uploaded` and `missing` hold the keys of the plays the server accepted and of those whose song it doesn't have
export const mergeHistory = (local, received, { uploaded = new Set(), missing = new Set() } = {}) => {
  const receivedIds = new Set(received.map((entry) => entry.n));
  const datesBySong = new Map();
  received.forEach((entry) => datesBySong.set(entry.s, [...(datesBySong.get(entry.s) ?? []), entry.ts]));

  const kept = local
    .filter((entry) => {
      if (entry.n) return !receivedIds.has(entry.n);
      if (uploaded.has(playKey(entry))) return false; // it comes back in `received`, or was already here
      return !datesBySong.get(entry.s)?.some((ts) => Math.abs(ts - entry.ts) <= SAME_PLAY_MS);
    })
    .map((entry) => (missing.has(playKey(entry)) ? { ...entry, x: 1 } : entry));
  return [...kept, ...received].sort((a, b) => a.ts - b.ts).slice(-MAX_ENTRIES);
};

// The server sends its whole list of playlists. Only what was played since `sent` is added.
export const mergeActivity = (local, received, sent) => {
  const known = new Set([...received, ...sent].map((entry) => `${entry.id}:${entry.ts}`));
  const recent = local.filter((entry) => !entry.n && !known.has(`${entry.id}:${entry.ts}`));
  return [...received.map((entry) => ({ ...entry, n: 1 })), ...recent].sort((a, b) => a.ts - b.ts).slice(-MAX_ACTIVITY);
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
// Subsonic has no play count for playlists, so they are logged here and shared through historySync.js.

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
