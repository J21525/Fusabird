// Turns a full track record, as returned by the server, into readable sections covering all of its data.
// Anything outside a known group goes to "Other data", so no field is lost if the server adds more later.
import { formatTime } from './formatTime.js';
import { locale, localized, t } from '../i18n/index.js';

const GROUPS = localized(() => [
  {
    title: t('General'),
    keys: [
      'title', 'artist', 'albumArtist', 'album', 'trackNumber', 'track', 'discNumber', 'discSubtitle',
      'year', 'date', 'originalYear', 'originalDate', 'releaseYear', 'releaseDate', 'genre', 'genres',
      'compilation', 'comment', 'explicitStatus', 'sortTitle', 'sortArtistName', 'sortAlbumName',
      'orderTitle', 'orderArtistName', 'orderAlbumName', 'catalogNum', 'isrc',
    ],
  },
  {
    title: t('Audio'),
    keys: [
      'suffix', 'codec', 'contentType', 'bitRate', 'bitDepth', 'sampleRate', 'channels', 'duration',
      'bpm', 'rgAlbumGain', 'rgAlbumPeak', 'rgTrackGain', 'rgTrackPeak', 'transcodedContentType',
    ],
  },
  {
    title: t('File'),
    keys: [
      'path', 'libraryPath', 'libraryId', 'folderId', 'size', 'hasCoverArt', 'missing', 'birthTime',
      'createdAt', 'created', 'updatedAt', 'changed', 'fullText',
    ],
  },
  {
    title: t('Statistics'),
    keys: [
      'playCount', 'playDate', 'played', 'rating', 'userRating', 'averageRating', 'starred', 'starredAt',
    ],
  },
  {
    title: t('Identifiers'),
    keys: [
      'id', 'albumId', 'artistId', 'albumArtistId', 'coverArt', 'parent', 'mediaType', 'type', 'isDir',
      'isVideo', 'musicBrainzId',
    ],
  },
]);

const LABELS = localized(() => ({
  title: t('Title'), artist: t('Artist'), albumArtist: t('Album artist'), album: t('Album'),
  trackNumber: t('Track number'), track: t('Track number'), discNumber: t('Disc'), discSubtitle: t('Disc subtitle'),
  year: t('Year'), date: t('Date'), originalYear: t('Original year'), originalDate: t('Original date'),
  releaseYear: t('Release year'), releaseDate: t('Release date'), genre: t('Genre'), genres: t('Genres'),
  compilation: t('Compilation'), comment: t('Comment'), explicitStatus: t('Explicit content'),
  sortTitle: t('Title (sort)'), sortArtistName: t('Artist (sort)'), sortAlbumName: t('Album (sort)'),
  orderTitle: t('Title (index)'), orderArtistName: t('Artist (index)'), orderAlbumName: t('Album (index)'),
  catalogNum: t('Catalog number'), isrc: 'ISRC',
  suffix: t('Format'), codec: t('Codec'), contentType: t('Content type'), bitRate: t('Bitrate'),
  bitDepth: t('Bit depth'), sampleRate: t('Sample rate'), channels: t('Channels'),
  duration: t('Duration'), bpm: 'BPM', rgAlbumGain: t('Album ReplayGain'), rgAlbumPeak: t('Album peak'),
  rgTrackGain: t('Track ReplayGain'), rgTrackPeak: t('Track peak'),
  transcodedContentType: t('Transcoded type'),
  path: t('Path'), libraryPath: t('Library path'), libraryId: t('Library'), folderId: t('Folder'), size: t('Size'),
  hasCoverArt: t('Has cover'), missing: t('File missing'), birthTime: t('File creation date'),
  createdAt: t('Added to library'), created: t('Added to library'), updatedAt: t('Last updated'),
  changed: t('Last modified'), fullText: t('Search text'),
  playCount: t('Plays'), playDate: t('Last played'), played: t('Last played'),
  rating: t('Rating'), userRating: t('Your rating'), averageRating: t('Average rating'),
  starred: t('Favorite'), starredAt: t('Favorited on'),
  id: t('Track ID'), albumId: t('Album ID'), artistId: t('Artist ID'), albumArtistId: t('Album artist ID'),
  coverArt: t('Cover ID'), parent: t('Parent folder'), mediaType: t('Media type'), type: t('Type'),
  isDir: t('Is folder'), isVideo: t('Is video'), musicBrainzId: 'MusicBrainz',
}));

const DATE_KEY_PATTERN = /(At|Date|Time|created|changed|played|starred)$/i;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T/;

const formatBytes = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toLocaleString(locale, { maximumFractionDigits: 2 })} ${units[unit]}`;
};

// camelCase → "Camel Case" for fields without a label of their own
const humanize = (key) => {
  const spaced = key.replace(/\./g, ' › ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

const formatScalar = (key, value) => {
  const name = key.split('.').pop();
  if (typeof value === 'boolean') return value ? t('Yes') : t('No');
  if (typeof value === 'string' && ISO_DATE_PATTERN.test(value)) {
    const date = new Date(value);
    // The server uses 0001-01-01 for "never", which makes no sense as a date
    return date.getFullYear() <= 1 ? null : date.toLocaleString(locale);
  }
  if (typeof value === 'string' && DATE_KEY_PATTERN.test(name) && !Number.isNaN(Date.parse(value))) {
    return new Date(value).toLocaleString(locale);
  }
  if (typeof value !== 'number') return String(value);

  switch (name) {
    case 'size': return formatBytes(value);
    case 'duration': return `${formatTime(value)} (${value.toLocaleString(locale, { maximumFractionDigits: 2 })} s)`;
    case 'bitRate': return `${value} kbps`;
    case 'bitDepth': return `${value} bits`;
    case 'sampleRate': return `${(value / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} kHz`;
    case 'rgAlbumGain':
    case 'rgTrackGain': return `${value.toLocaleString(locale, { maximumFractionDigits: 2 })} dB`;
    case 'bpm': return `${value} BPM`;
    default: return value.toLocaleString(locale, { maximumFractionDigits: 4, useGrouping: false });
  }
};

// Flattens nested objects (e.g. `tags` or `participants`) into "path → value" rows
const flatten = (value, prefix = '', depth = 0, rows = []) => {
  if (value === null || value === undefined || value === '') return rows;

  if (Array.isArray(value)) {
    const allPrimitive = value.every((item) => item === null || typeof item !== 'object');
    if (allPrimitive) {
      const text = value.filter((item) => item !== null && item !== '').map(String).join(', ');
      if (text) rows.push({ key: prefix, value: text });
    } else if (depth < 3) {
      value.forEach((item, index) => flatten(item, `${prefix}.${index + 1}`, depth + 1, rows));
    } else {
      rows.push({ key: prefix, value: JSON.stringify(value) });
    }
    return rows;
  }

  if (typeof value === 'object') {
    if (depth >= 3) rows.push({ key: prefix, value: JSON.stringify(value) });
    else Object.entries(value).forEach(([key, inner]) => flatten(inner, prefix ? `${prefix}.${key}` : key, depth + 1, rows));
    return rows;
  }

  const formatted = formatScalar(prefix, value);
  if (formatted !== null) rows.push({ key: prefix, value: formatted });
  return rows;
};

// Returns [{ title, rows: [{ key, label, value, long }] }]
export const buildDetailSections = (song) => {
  if (!song) return [];
  const rows = flatten(song);
  const assigned = new Set();

  const sections = GROUPS.map((group) => {
    const groupRows = rows.filter((row) => {
      const root = row.key.split('.')[0];
      const belongs = group.keys.includes(root) && !assigned.has(row.key);
      if (belongs) assigned.add(row.key);
      return belongs;
    });
    return { title: group.title, rows: groupRows };
  });

  const others = rows.filter((row) => !assigned.has(row.key));
  sections.push({ title: t('Other data'), rows: others });

  return sections
    .map((section) => ({
      title: section.title,
      rows: section.rows.map((row) => ({
        key: row.key,
        label: LABELS[row.key] ?? humanize(row.key),
        value: row.value,
        // Long text (lyrics, paths, comments) is shown as a block
        long: row.value.length > 60 || row.value.includes('\n'),
      })),
    }))
    .filter((section) => section.rows.length > 0);
};
