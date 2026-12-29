// Options for the settings dialog. Each one carries the values applied to the page.
// New themes also need a matching block in themes.css.

import { DEFAULT_NOW_PLAYING } from './nowPlayingOptions.js';
import { DEFAULT_TRANSCODING } from './transcodingOptions.js';

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  textSize: 'md',
  density: 'normal',
  cardSize: 'md',
  useCache: true,
  autoQueue: false,
  videoMatching: 'exact', // 'exact' = names must match; 'flexible' = ignores remaster tags, parentheses and artist
  videoQuality: 'auto', // 'auto' (lite version in the mini player and left column) | 'saver' (always lite) | 'original'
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
};

// "colors" is only used for the swatch in the settings dialog
export const THEME_OPTIONS = [
  { value: 'dark', label: 'Petrol', colors: ['#101c20', '#1a2a2f', '#ff9b71'] },
  { value: 'midnight', label: 'Midnight', colors: ['#070b16', '#172036', '#8fb0ff'] },
  { value: 'forest', label: 'Forest', colors: ['#060b08', '#17251c', '#6fdc97'] },
  { value: 'wine', label: 'Wine', colors: ['#0d0609', '#2a1219', '#ff8fa3'] },
  { value: 'black', label: 'Black', colors: ['#000000', '#212121', '#ffffff'] },
  { value: 'light', label: 'Light', colors: ['#edf2f1', '#f9fbfa', '#b5431b'] },
];

export const TEXT_SIZE_OPTIONS = [
  { value: 'sm', label: 'Small', scale: 0.9 },
  { value: 'md', label: 'Normal', scale: 1 },
  { value: 'lg', label: 'Large', scale: 1.15 },
  { value: 'xl', label: 'Extra large', scale: 1.3 },
];

export const DENSITY_OPTIONS = [
  { value: 'compact', label: 'Compact', rowPadY: 2, rowCover: 32 },
  { value: 'normal', label: 'Normal', rowPadY: 6, rowCover: 44 },
  { value: 'spacious', label: 'Spacious', rowPadY: 12, rowCover: 56 },
];

export const CARD_SIZE_OPTIONS = [
  { value: 'sm', label: 'Small', min: 130, width: 150 },
  { value: 'md', label: 'Medium', min: 150, width: 180 },
  { value: 'lg', label: 'Large', min: 190, width: 220 },
];

// Accent presets (besides the palette color and a custom one)
export const ACCENT_PRESETS = ['#ff9b71', '#ff5a7a', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];
export const BACKGROUND_PRESETS = ['#101c20', '#000000', '#0b0f1a', '#14101f', '#10201a', '#2a1218', '#1c1c1c', '#f5f5f7', '#fdf6e3'];

// Archivo ships with the app and the rest are system stacks, so everything works offline
export const FONT_OPTIONS = [
  { value: 'default', label: 'Default', stack: '"Archivo Variable", system-ui, sans-serif' },
  { value: 'system', label: 'System', stack: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
  { value: 'serif', label: 'Serif', stack: 'Georgia, "Times New Roman", serif' },
  { value: 'mono', label: 'Monospace', stack: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace' },
  { value: 'rounded', label: 'Rounded', stack: 'ui-rounded, "Nunito", "Varela Round", "Trebuchet MS", sans-serif' },
  { value: 'humanist', label: 'Humanist', stack: '"Trebuchet MS", "Gill Sans", Calibri, sans-serif' },
  { value: 'script', label: 'Handwritten', stack: '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive' },
];

export const PLAYER_STYLE_OPTIONS = [
  { value: 'classic', label: 'Classic' },
  { value: 'floating', label: 'Floating' },
  { value: 'glass', label: 'Glass' },
  { value: 'compact', label: 'Compact' },
  { value: 'accent', label: 'Accent' },
];

export const LIST_STYLE_OPTIONS = [
  { value: 'rows', label: 'Rows' },
  { value: 'zebra', label: 'Zebra' },
  { value: 'cards', label: 'Cards' },
  { value: 'lines', label: 'Lines' },
  { value: 'minimal', label: 'No covers' },
];

export const COVER_SHAPE_OPTIONS = [
  { value: 'square', label: 'Square', radius: '0px' },
  { value: 'rounded', label: 'Rounded', radius: '8px' },
  { value: 'circle', label: 'Circular', radius: '50%' },
];

export const RADIUS_OPTIONS = [
  { value: 'sharp', label: 'Sharp', radius: '2px' },
  { value: 'normal', label: 'Normal', radius: '12px' },
  { value: 'round', label: 'Extra rounded', radius: '24px' },
];

export const MOTION_OPTIONS = [
  { value: 'full', label: 'Full' },
  { value: 'reduced', label: 'Reduced' },
];
