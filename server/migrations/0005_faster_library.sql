-- Lyrics made every row of `songs` several times larger, and each list had to read past them.
CREATE TABLE song_lyrics (
  song_id TEXT PRIMARY KEY REFERENCES songs(id) ON DELETE CASCADE,
  lyrics  TEXT NOT NULL
);
INSERT INTO song_lyrics SELECT id, lyrics FROM songs WHERE lyrics IS NOT NULL;
ALTER TABLE songs DROP COLUMN lyrics;

-- Every new file looks for a missing song it could be. Without this, a first scan reads the whole table once per file.
CREATE INDEX songs_moved ON songs(size) WHERE missing = 1;
CREATE INDEX songs_listed ON songs(missing, title COLLATE NOCASE, id);
CREATE INDEX albums_newest ON albums(created_at DESC, name COLLATE NOCASE);
