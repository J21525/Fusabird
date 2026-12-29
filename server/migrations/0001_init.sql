CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  is_admin      INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL
);

-- Only hashes are stored: a leaked database can't be used to impersonate anyone.
CREATE TABLE sessions (
  token_hash          TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subsonic_salt       TEXT NOT NULL,
  subsonic_token_hash TEXT NOT NULL,
  expires_at          INTEGER NOT NULL
);
CREATE INDEX sessions_salt ON sessions(subsonic_salt);

CREATE TABLE artists (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  image_path TEXT
);

CREATE TABLE albums (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  artist_id    TEXT NOT NULL REFERENCES artists(id),
  artist       TEXT NOT NULL,
  year         INTEGER,
  genre        TEXT,
  song_count   INTEGER NOT NULL DEFAULT 0,
  duration     REAL NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL,
  cover_source TEXT
);
CREATE INDEX albums_artist ON albums(artist_id);

-- Files that disappear are flagged as missing rather than deleted, so plays, favorites and
-- playlists survive an unmounted disk or a reorganized folder.
CREATE TABLE songs (
  id           TEXT PRIMARY KEY,
  path         TEXT NOT NULL UNIQUE,
  mtime        INTEGER NOT NULL,
  size         INTEGER NOT NULL,
  missing      INTEGER NOT NULL DEFAULT 0,
  title        TEXT NOT NULL,
  artist       TEXT NOT NULL,
  artist_id    TEXT NOT NULL REFERENCES artists(id),
  album        TEXT NOT NULL,
  album_id     TEXT NOT NULL REFERENCES albums(id),
  album_artist TEXT NOT NULL,
  track        INTEGER,
  disc         INTEGER,
  year         INTEGER,
  genre        TEXT,
  duration     REAL NOT NULL,
  bit_rate     INTEGER,
  sample_rate  INTEGER,
  bit_depth    INTEGER,
  channels     INTEGER,
  suffix       TEXT NOT NULL,
  has_cover    INTEGER NOT NULL DEFAULT 0,
  lyrics       TEXT,
  created_at   INTEGER NOT NULL
);
CREATE INDEX songs_album ON songs(album_id, missing);
CREATE INDEX songs_artist ON songs(artist_id, missing);
CREATE INDEX songs_title ON songs(title COLLATE NOCASE);

CREATE TABLE song_genres (
  song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  genre   TEXT NOT NULL COLLATE NOCASE,
  PRIMARY KEY (genre, song_id)
) WITHOUT ROWID;
CREATE INDEX song_genres_song ON song_genres(song_id);

CREATE TABLE videos (
  id         TEXT PRIMARY KEY,
  path       TEXT NOT NULL UNIQUE,
  title      TEXT NOT NULL,
  artist     TEXT,
  album      TEXT,
  size       INTEGER NOT NULL,
  mtime      INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

-- Per-user state for songs, albums and artists.
CREATE TABLE annotations (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_type   TEXT NOT NULL CHECK (item_type IN ('song', 'album', 'artist')),
  item_id     TEXT NOT NULL,
  play_count  INTEGER NOT NULL DEFAULT 0,
  last_played INTEGER,
  starred_at  INTEGER,
  PRIMARY KEY (user_id, item_type, item_id)
) WITHOUT ROWID;

-- One row per listen. Navidrome only keeps a counter and the last date.
CREATE TABLE plays (
  id        INTEGER PRIMARY KEY,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  song_id   TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  played_at INTEGER NOT NULL
);
CREATE INDEX plays_user_time ON plays(user_id, played_at);

CREATE TABLE playlists (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  comment    TEXT,
  public     INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE playlist_songs (
  playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
  position    INTEGER NOT NULL,
  song_id     TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  PRIMARY KEY (playlist_id, position)
) WITHOUT ROWID;

CREATE VIRTUAL TABLE search USING fts5(
  kind UNINDEXED, id UNINDEXED, text, tokenize = "unicode61 remove_diacritics 2"
);
