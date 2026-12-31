-- Who can open a playlist, besides its owner. `public` is still everyone in the server.
CREATE TABLE playlist_members (
  playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  can_add     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (playlist_id, user_id)
) WITHOUT ROWID;
CREATE INDEX playlist_members_user ON playlist_members(user_id);

-- Null in the songs that were already there
ALTER TABLE playlist_songs ADD COLUMN added_by TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE playlist_songs ADD COLUMN added_at INTEGER;

-- 'auto', 'one', 'four', 'nine', 'image' or a color such as '#3b82f6'
ALTER TABLE playlists ADD COLUMN cover TEXT NOT NULL DEFAULT 'auto';
CREATE TABLE playlist_covers (
  playlist_id  TEXT PRIMARY KEY REFERENCES playlists(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL,
  data         BLOB NOT NULL
);

-- What an administrator took away from a user. Everything is allowed by default.
CREATE TABLE user_denials (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission TEXT NOT NULL,
  PRIMARY KEY (user_id, permission)
) WITHOUT ROWID;
