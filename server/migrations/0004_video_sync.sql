-- The database is the only source of the video sync. The tags older versions read from the file names are copied here
-- once per video (`tags_read`), and are ignored afterwards.
ALTER TABLE video_details ADD COLUMN manual_offset REAL;
ALTER TABLE video_details ADD COLUMN manual_rate REAL;
ALTER TABLE video_details ADD COLUMN loops INTEGER NOT NULL DEFAULT 0;
ALTER TABLE video_details ADD COLUMN linked_song TEXT;
ALTER TABLE video_details ADD COLUMN only_year INTEGER;
ALTER TABLE video_details ADD COLUMN only_album TEXT;
ALTER TABLE video_details ADD COLUMN tags_read INTEGER NOT NULL DEFAULT 0;

-- The video of each song, worked out after every scan so browsers don't have to.
CREATE TABLE video_songs (
  song_id TEXT PRIMARY KEY,
  path    TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX video_songs_path ON video_songs(path);
