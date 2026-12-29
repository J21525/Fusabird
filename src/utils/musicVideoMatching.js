// Matching between songs and videos in /MusicVideos.
//
// Recommended folder layout:
//   MusicVideos/Artist/Album/Title.mp4
//   MusicVideos/Artist/Singles/Title.mp4      ("Single" and the Spanish "Sencillo(s)" also work: no album)
// Artist and album come from the folders, and the file is named after the song. The flat "Artist - Title.mp4" style
// is also accepted at any level.
//
// Optional tags in the file name (one per bracket, or several separated by ";"):
//   year=N    the track must be from that year     album=...  the track must belong to that album
//   offset=N  second of the video that matches audio time 0
//   rate=N    video speed relative to the audio (1 = same)      loop  repeat the video
// A bracket that isn't a known tag (e.g. "[Take 18]") is treated as part of the title.
//
// Exact mode (default): artist and title must equal the server's, including parentheses and text such as
// "Remastered 2014" or "Take 18"; only case, accents and punctuation are ignored. A video in an album folder requires
// the track to be from that album; in "Singles" it applies to any album.
// Flexible mode: also ignores "remaster", tries the title without parentheses, and accepts other albums and files
// without an artist.

const REMASTER_NOISE = /[([]?\s*(\d{4}\s+)?remaster(ed)?(\s+\d{4})?\s*[)\]]?/gi;
const KNOWN_TAGS = ['year', 'album', 'offset', 'rate', 'loop'];
const SINGLES_FOLDER = /^(singles?|no album|sencillos?|sin [aá]lbum)$/i;

export const normalize = (text) =>
  String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const looseTitleVariants = (title) => {
  const clean = String(title ?? '').replace(REMASTER_NOISE, ' ').replace(/\s[-–—]\s*$/, '');
  return [...new Set([normalize(clean), normalize(clean.replace(/[([][^)\]]*[)\]]/g, ' '))].filter(Boolean))];
};

const parseNumber = (text) => {
  const value = Number.parseFloat(String(text).replace(',', '.'));
  return Number.isFinite(value) ? value : null;
};

// Splits the name into { cleanName, tags }; brackets that aren't tags stay in the name
const extractTags = (baseName) => {
  // offset and rate stay null when the name doesn't set them, which tells tags apart from automatic sync
  const tags = { offset: null, rate: null, loop: false, year: null, album: null };
  const cleanName = baseName.replace(/\s*\[([^\]]*)\]/g, (whole, content) => {
    const parsed = content
      .split(';')
      .map((token) => token.trim())
      .filter(Boolean)
      .map((token) => {
        const separator = token.indexOf('=');
        return separator === -1
          ? { key: token.toLowerCase(), value: '' }
          : { key: token.slice(0, separator).trim().toLowerCase(), value: token.slice(separator + 1).trim() };
      });
    if (parsed.length === 0 || !parsed.every(({ key }) => KNOWN_TAGS.includes(key))) return whole;

    parsed.forEach(({ key, value }) => {
      if (key === 'loop') tags.loop = true;
      if (key === 'offset' && parseNumber(value) !== null) tags.offset = parseNumber(value);
      if (key === 'rate' && parseNumber(value) > 0) tags.rate = parseNumber(value);
      if (key === 'year' && parseNumber(value) !== null) tags.year = Math.round(parseNumber(value));
      if (key === 'album' && value) tags.album = normalize(value);
    });
    return '';
  });
  return { cleanName: cleanName.trim(), tags };
};

// Builds the video entry from its path [Artist, Album, file]
export const parseVideoPath = (segments, { mtime = 0, size = 0 } = {}) => {
  const fileName = segments[segments.length - 1];
  const folders = segments.slice(0, -1);
  const { cleanName, tags } = extractTags(fileName.replace(/\.[^.]+$/, ''));

  let artist = folders[0] ?? '';
  let album = null;
  if (folders.length >= 2 && !SINGLES_FOLDER.test(folders[1])) [, album] = folders;
  let title = cleanName;

  // Flat "Artist - Title" style: the file's prefix is used when there is no artist folder
  const parts = cleanName.split(/\s[-–—]\s/);
  if (parts.length > 1) {
    if (!artist) {
      [artist] = parts;
      title = parts.slice(1).join(' - ');
    } else if (normalize(parts[0]) === normalize(artist)) {
      title = parts.slice(1).join(' - ');
    }
  }
  return {
    key: segments.join('/'),
    artist,
    album,
    isSingle: folders.length >= 1 && album === null,
    title,
    fileName,
    path: segments,
    mtime,
    size,
    tags,
  };
};

const addTo = (map, key, entry) => map.set(key, [...(map.get(key) ?? []), entry]);

// entries: parseVideoPath results + url. Returns the search index
export const buildVideoIndex = (entries) => {
  const exact = new Map();
  const loose = new Map();

  const prepared = entries.map((entry) => ({
    ...entry,
    ...entry.tags,
    key: entry.key ?? entry.path.join('/'),
    albumKey: entry.album ? normalize(entry.album) : null,
    artistKey: normalize(entry.artist),
  }));

  prepared.forEach((entry) => {
    if (entry.artistKey) addTo(exact, `${entry.artistKey}|${normalize(entry.title)}`, entry);
    looseTitleVariants(entry.title).forEach((variant) => addTo(loose, `${entry.artistKey}|${variant}`, entry));
  });

  return { exact, loose, entries: prepared, size: prepared.length };
};

// Among files with the same name, picks the one that satisfies album / year (most specific first)
const pickCandidate = (candidates, track, strictAlbum) => {
  const trackAlbum = normalize(track.album);
  const matches = (entry, withAlbumFolder) =>
    (entry.year === null || entry.year === track.year) &&
    (entry.album === null || entry.album === trackAlbum) &&
    (!withAlbumFolder || entry.albumKey === null || entry.albumKey === trackAlbum);
  const specificity = (entry) =>
    (entry.year !== null ? 1 : 0) + (entry.album !== null ? 1 : 0) + (entry.albumKey !== null ? 1 : 0);

  const list = candidates ?? [];
  const strict = list.filter((entry) => matches(entry, true)).sort((a, b) => specificity(b) - specificity(a))[0];
  if (strict || strictAlbum) return strict ?? null;
  return list.filter((entry) => matches(entry, false))[0] ?? null;
};

// mode: 'exact' (default) or 'flexible'
export const findVideo = (index, track, mode = 'exact') => {
  if (!index || index.size === 0 || !track) return null;
  const artist = normalize(track.artist);

  const exactHit = pickCandidate(index.exact.get(`${artist}|${normalize(track.title)}`), track, mode !== 'flexible');
  if (exactHit || mode !== 'flexible') return exactHit;

  const titles = looseTitleVariants(track.title);
  for (const title of titles) {
    const hit = pickCandidate(index.loose.get(`${artist}|${title}`), track, false);
    if (hit) return hit;
  }
  for (const title of titles) {
    const hit = pickCandidate(index.loose.get(`|${title}`), track, false);
    if (hit) return hit;
  }
  return null;
};
