-- Songs already have `plays`. The name is kept because the playlist can be deleted later.
CREATE TABLE playlist_plays (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  played_at   INTEGER NOT NULL,
  playlist_id TEXT NOT NULL,
  name        TEXT NOT NULL,
  PRIMARY KEY (user_id, played_at, playlist_id)
) WITHOUT ROWID;
