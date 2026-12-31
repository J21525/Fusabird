// Options for the settings dialog. Each one carries the values applied to the page.
// New themes also need a matching block in themes.css.

import { DEFAULT_NOW_PLAYING } from './nowPlayingOptions.js';
import { DEFAULT_TRANSCODING } from './transcodingOptions.js';
import { localized, t } from '../i18n/index.js';

export const DEFAULT_SETTINGS = {
  language: 'auto', // 'auto' (the one of the browser) | a language of src/i18n
  theme: 'graphite',
  oled: false, // true black background, only for the themes with `hasOled`
  textSize: 'md',
  density: 'normal',
  cardSize: 'md',
  useCache: true,
  autoQueue: false,
  videoQuality: 'auto', // 'auto' (by view, screen and connection) | 'original' | 'medium' (720p) | 'saver' (the lightest)
  videoLoadMode: 'auto', // 'auto' (holds back on slow connections) | 'always' | 'manual' (only after pressing "Load video")
  audioWaitsVideo: false, // pause the audio while the video loads
  videoWaitsAudio: false, // hold the video while the audio loads
  videoShowInfo: true, // show the title and details next to the left-column video
  videoSize: 'normal',
  musicVideos: true, // show the music video, when there is one, instead of the cover
  nowPlaying: DEFAULT_NOW_PLAYING,
  transcoding: DEFAULT_TRANSCODING,
  // Advanced customization. 'theme' means "use the selected palette's color"
  accent: 'theme',
  bgColor: 'theme',
  wallpaper: 'none', // 'none' | built-in wallpaper id | 'custom' (uploaded photo)
  wallpaperRev: 0, // bumped whenever the uploaded photo changes, to reapply it
  fontBody: 'default',
  fontHeading: 'default',
  fontPlayer: 'default',
  fontLyrics: 'default',
  playerStyle: 'classic',
  listStyle: 'rows',
  coverShape: 'rounded',
  radius: 'normal',
  motion: 'full',
  sectionPlace: 'original', // 'original' (the one of each page) | 'top' | 'bottom' | 'left' | 'right'
  sectionsByPage: false, // each page can have its own place, in pagePlaces
  pagePlaces: {}, // { id of SECTION_PAGES: place }
  keyboardNavigation: false, // Tab moves between buttons and Space presses them, instead of only playing and pausing
};

// "colors" is only used for the swatch in the settings dialog
export const THEME_OPTIONS = localized(() => [
  { value: 'graphite', label: t('Graphite'), colors: ['#16181d', '#242830', '#ffc21a'], hasOled: true },
  { value: 'white', label: t('Off White'), colors: ['#f3f4f7', '#ffffff', '#1b34c9'], isLight: true },
  { value: 'cobalt', label: t('Cobalt'), colors: ['#152a8c', '#2340b4', '#ffc21a'], hasOled: true },
  { value: 'neon', label: t('Neon'), colors: ['#0d0f0a', '#1d2116', '#d4ff3a'], hasOled: true },
  { value: 'butter', label: t('Butter'), colors: ['#ffd95a', '#ffe99e', '#1a1606'], isLight: true },
  { value: 'coral', label: t('Coral'), colors: ['#ffd3ca', '#fff1ee', '#b3230e'], isLight: true },
]);

// Themes of the versions before 2.4.0, which may still be in the settings of an account
export const OLD_THEMES = {
  dark: { theme: 'graphite' },
  black: { theme: 'graphite', oled: true },
  midnight: { theme: 'cobalt' },
  forest: { theme: 'graphite' },
  wine: { theme: 'graphite' },
  light: { theme: 'white' },
};

export const TEXT_SIZE_OPTIONS = localized(() => [
  { value: 'sm', label: t('Small'), scale: 0.9 },
  { value: 'md', label: t('Normal'), scale: 1 },
  { value: 'lg', label: t('Large'), scale: 1.15 },
  { value: 'xl', label: t('Extra large'), scale: 1.3 },
]);

export const DENSITY_OPTIONS = localized(() => [
  { value: 'compact', label: t('Compact'), rowPadY: 2, rowCover: 32 },
  { value: 'normal', label: t('Normal'), rowPadY: 6, rowCover: 44 },
  { value: 'spacious', label: t('Spacious'), rowPadY: 12, rowCover: 56 },
]);

export const CARD_SIZE_OPTIONS = localized(() => [
  { value: 'sm', label: t('Small'), min: 130, width: 150 },
  { value: 'md', label: t('Medium'), min: 150, width: 180 },
  { value: 'lg', label: t('Large'), min: 190, width: 220 },
]);

// Accent presets (besides the palette color and a custom one)
export const ACCENT_PRESETS = ['#ffc21a', '#ff8a1f', '#ff4a32', '#ff7d6b', '#d4ff3a', '#22c55e', '#06b6d4', '#5c78ff', '#2a4bff'];
export const BACKGROUND_PRESETS = ['#16181d', '#000000', '#0d0f0a', '#0f2070', '#152a8c', '#242830', '#f3f4f7', '#ffffff', '#ffd95a'];

// 'Default' uses the fonts of the app (see index.css), which ship with it. The rest are system stacks, so everything works offline
export const FONT_OPTIONS = localized(() => [
  { value: 'default', label: t('Default'), stack: null },
  { value: 'system', label: t('System'), stack: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
  { value: 'serif', label: t('Serif'), stack: 'Georgia, "Times New Roman", serif' },
  { value: 'mono', label: t('Monospace'), stack: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace' },
  { value: 'rounded', label: t('Rounded'), stack: 'ui-rounded, "Nunito", "Varela Round", "Trebuchet MS", sans-serif' },
  { value: 'humanist', label: t('Humanist'), stack: '"Trebuchet MS", "Gill Sans", Calibri, sans-serif' },
  { value: 'script', label: t('Handwritten'), stack: '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive' },
]);

export const PLAYER_STYLE_OPTIONS = localized(() => [
  { value: 'classic', label: t('Classic') },
  { value: 'floating', label: t('Floating') },
  { value: 'glass', label: t('Glass') },
  { value: 'compact', label: t('Compact') },
  { value: 'accent', label: t('Accent') },
]);

export const LIST_STYLE_OPTIONS = localized(() => [
  { value: 'rows', label: t('Rows') },
  { value: 'zebra', label: t('Zebra') },
  { value: 'cards', label: t('Cards') },
  { value: 'lines', label: t('Lines') },
  { value: 'minimal', label: t('No covers') },
]);

export const COVER_SHAPE_OPTIONS = localized(() => [
  { value: 'square', label: t('Square'), radius: '0px' },
  { value: 'rounded', label: t('Rounded'), radius: '8px' },
  { value: 'circle', label: t('Circular'), radius: '50%' },
]);

export const RADIUS_OPTIONS = localized(() => [
  { value: 'sharp', label: t('Sharp'), radius: '2px' },
  { value: 'normal', label: t('Normal'), radius: '12px' },
  { value: 'round', label: t('Extra rounded'), radius: '24px' },
]);

export const MOTION_OPTIONS = localized(() => [
  { value: 'full', label: t('Full') },
  { value: 'reduced', label: t('Reduced') },
]);
