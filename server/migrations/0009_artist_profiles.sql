-- What administrators write about an artist
CREATE TABLE artist_profiles (
  artist_id      TEXT PRIMARY KEY REFERENCES artists(id) ON DELETE CASCADE,
  bio            TEXT NOT NULL DEFAULT '',
  bio_source     TEXT NOT NULL DEFAULT '', -- address of the page it comes from
  bio_credit     TEXT NOT NULL DEFAULT '', -- who wrote it, and its license
  links          TEXT NOT NULL DEFAULT '[]', -- [{ "label", "url" }]
  musicbrainz_id TEXT NOT NULL DEFAULT ''
);

-- Uploaded images. Those of the folder of the artist are read from there. A new image has a new id, so browsers that
-- keep the old one ask for it again.
CREATE TABLE artist_images (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  artist_id    TEXT NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('photo', 'banner', 'logo', 'gallery')),
  content_type TEXT NOT NULL,
  data         BLOB NOT NULL,
  credit       TEXT NOT NULL DEFAULT ''
);
CREATE INDEX artist_images_artist ON artist_images(artist_id, kind);

-- Other names of an artist. `alias_id` is the id that name would have.
CREATE TABLE artist_aliases (
  alias_id  TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  artist_id TEXT NOT NULL REFERENCES artists(id) ON DELETE CASCADE
) WITHOUT ROWID;
CREATE INDEX artist_aliases_artist ON artist_aliases(artist_id);
