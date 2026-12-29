-- What users customize follows them to every device. Browsers only keep a copy.
CREATE TABLE profiles (
  user_id   TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  alias     TEXT NOT NULL DEFAULT '',
  avatar_id TEXT,
  photo     TEXT,
  bio       TEXT NOT NULL DEFAULT '',
  color     TEXT,
  banner    TEXT,
  settings  TEXT,
  audio     TEXT
);

CREATE TABLE user_images (
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('banner', 'wallpaper')),
  content_type TEXT NOT NULL,
  data         BLOB NOT NULL,
  updated_at   INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind)
);

CREATE TABLE server_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
) WITHOUT ROWID;

ALTER TABLE videos ADD COLUMN has_lite INTEGER NOT NULL DEFAULT 0;

-- Prepared by administrators, used by everyone. Kept apart from `videos` so it survives a file that goes away for
-- a while. The *_mtime columns tell which version of the file the data belongs to.
CREATE TABLE video_details (
  path         TEXT PRIMARY KEY,
  adjust       REAL NOT NULL DEFAULT 0,
  duration     REAL,
  probed_mtime INTEGER,
  thumbnail    BLOB,
  thumbnail_at INTEGER,
  sync_status  TEXT,
  sync_offset  REAL,
  sync_rate    REAL,
  confidence   REAL,
  song_id      TEXT,
  sync_message TEXT,
  synced_mtime INTEGER,
  synced_at    INTEGER
);
