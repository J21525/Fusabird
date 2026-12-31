-- The rules of a smart playlist, as JSON (see smart.rs). Null in the others.
-- Its songs are also in `playlist_songs`, renewed when somebody opens it, so every app sees them.
ALTER TABLE playlists ADD COLUMN rules TEXT;
