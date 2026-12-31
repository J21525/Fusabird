// Now-playing screen options (fonts, colors, sizes, visible details...).

import { localized, t } from '../i18n/index.js';

// The font of the lyrics and the options of the video are in the general settings, because other screens use them too
export const DEFAULT_NOW_PLAYING = {
  lyricsSize: 'md',
  lyricsAlign: 'center',
  accent: 'app',
  background: 'cover',
  coverSize: 'md',
  visualizer: 'bars',
  // Details shown below the cover
  elements: {
    title: true,
    artist: true,
    album: true,
    year: true,
    format: true,
    genre: true,
    bitrate: true,
    plays: false,
  },
};

export const LYRICS_SIZE_OPTIONS = localized(() => [
  { value: 'sm', label: t('Small'), scale: 0.8 },
  { value: 'md', label: t('Medium'), scale: 1 },
  { value: 'lg', label: t('Large'), scale: 1.25 },
  { value: 'xl', label: t('Extra large'), scale: 1.5 },
]);

export const LYRICS_ALIGN_OPTIONS = localized(() => [
  { value: 'left', label: t('Left') },
  { value: 'center', label: t('Center') },
  { value: 'right', label: t('Right') },
]);

// Without a color, it is the one of the app or of the cover (see useNowPlayingAccent.js)
export const ACCENT_OPTIONS = localized(() => [
  { value: 'app', label: t('Same as the app'), color: null },
  { value: 'white', label: t('White'), color: '#ffffff' },
  { value: 'amber', label: t('Amber'), color: '#ffc857' },
  { value: 'mint', label: t('Mint'), color: '#6fdc97' },
  { value: 'sky', label: t('Sky'), color: '#8fb0ff' },
  { value: 'rose', label: t('Pink'), color: '#ff8fa3' },
  { value: 'violet', label: t('Violet'), color: '#c3a6ff' },
  { value: 'cover', label: t('Match cover'), color: null },
]);

export const BACKGROUND_OPTIONS = localized(() => [
  { value: 'cover', label: t('Blurred cover') },
  { value: 'gradient', label: t('Gradient') },
  { value: 'black', label: t('Black') },
]);

export const COVER_SIZE_OPTIONS = localized(() => [
  { value: 'sm', label: t('Small'), size: '36vh' },
  { value: 'md', label: t('Medium'), size: '52vh' },
  { value: 'lg', label: t('Large'), size: '64vh' },
]);

export const ELEMENT_OPTIONS = localized(() => [
  { id: 'title', label: t('Title') },
  { id: 'artist', label: t('Artist') },
  { id: 'album', label: t('Album') },
  { id: 'year', label: t('Year') },
  { id: 'format', label: t('File type (FLAC, MP3…)') },
  { id: 'genre', label: t('Genre') },
  { id: 'bitrate', label: t('Quality (kbps)') },
  { id: 'plays', label: t('Plays') },
]);

// Audio visualizer styles
export const VISUALIZER_OPTIONS = localized(() => [
  { value: 'bars', label: t('Bars'), description: t('Classic equalizer') },
  { value: 'mirror', label: t('Mirror'), description: t('Symmetric bars') },
  { value: 'wave', label: t('Wave'), description: t('Live waveform') },
  { value: 'radial', label: t('Radial'), description: t('Bars in a circle') },
  { value: 'area', label: t('Spectrum'), description: t('Smoothed area') },
  { value: 'dots', label: t('Dots'), description: t('Light matrix') },
]);

// Portrait screens, where the now-playing screen has room for one thing at a time
export const COMPACT_QUERY = '(max-width: 1023px) and (orientation: portrait), (max-width: 559px)';
