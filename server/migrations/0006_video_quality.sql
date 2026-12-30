ALTER TABLE videos ADD COLUMN has_medium INTEGER NOT NULL DEFAULT 0;

-- What the headers of each file say, to warn about the videos that may play badly. `codec` is null if it can't be read.
CREATE TABLE video_health (
  path          TEXT PRIMARY KEY,
  size          INTEGER NOT NULL,
  mtime         INTEGER NOT NULL,
  codec         TEXT,
  width         INTEGER NOT NULL DEFAULT 0,
  height        INTEGER NOT NULL DEFAULT 0,
  kbps          INTEGER NOT NULL DEFAULT 0,
  fps           REAL NOT NULL DEFAULT 0,
  keyframe_gap  REAL,
  is_deep_color INTEGER NOT NULL DEFAULT 0,
  index_first   INTEGER NOT NULL DEFAULT 1
) WITHOUT ROWID;
