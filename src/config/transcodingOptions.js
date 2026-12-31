// Transcoding: the server converts audio to a lighter format before sending it.
// It can be limited to certain file types (FLAC and WAV are heavy, for instance; MP3 rarely needs it).

import { localized, t } from '../i18n/index.js';

// "suffixes" are the extensions the server reports for each track
export const TRANSCODE_FILE_TYPES = localized(() => [
  { id: 'flac', label: 'FLAC', note: t('Lossless'), suffixes: ['flac'] },
  { id: 'wav', label: 'WAV / AIFF', note: t('Uncompressed'), suffixes: ['wav', 'aiff', 'aif'] },
  { id: 'alac', label: 'ALAC / M4A', note: t('Apple Lossless or AAC'), suffixes: ['m4a', 'alac'] },
  { id: 'ogg', label: 'OGG / Opus', note: '', suffixes: ['ogg', 'opus', 'oga'] },
  { id: 'mp3', label: 'MP3', note: t('Already lightweight'), suffixes: ['mp3'] },
  { id: 'aac', label: 'AAC / WMA', note: '', suffixes: ['aac', 'wma'] },
  { id: 'other', label: t('Other formats'), note: 'APE, WV, DSD...', suffixes: [] },
]);

export const TRANSCODE_FORMATS = [
  { value: 'mp3', label: 'MP3' },
  { value: 'opus', label: 'Opus' },
  { value: 'aac', label: 'AAC' },
];

export const TRANSCODE_BITRATES = [
  { value: 96, label: '96 kbps' },
  { value: 128, label: '128 kbps' },
  { value: 192, label: '192 kbps' },
  { value: 256, label: '256 kbps' },
  { value: 320, label: '320 kbps' },
];

export const DEFAULT_TRANSCODING = {
  enabled: false,
  format: 'mp3',
  maxBitRate: 192,
  // Only the heavy formats are selected by default
  types: { flac: true, wav: true, alac: true, ogg: false, mp3: false, aac: false, other: true },
  respectDataSaver: true, // transcode everything when the browser asks to save data
};

export const getFileTypeId = (suffix) => {
  const lower = String(suffix ?? '').toLowerCase();
  return TRANSCODE_FILE_TYPES.find((type) => type.suffixes.includes(lower))?.id ?? 'other';
};

// Returns null (send the original file) or { format, maxBitRate }
export const getTranscodeRule = (transcoding, suffix) => {
  if (!transcoding?.enabled) return null;
  const saveData = transcoding.respectDataSaver && typeof navigator !== 'undefined' && navigator.connection?.saveData;
  if (!saveData && !transcoding.types?.[getFileTypeId(suffix)]) return null;
  return { format: transcoding.format, maxBitRate: transcoding.maxBitRate };
};
