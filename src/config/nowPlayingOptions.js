// Now-playing screen options (fonts, colors, sizes, visible details...).

export const DEFAULT_NOW_PLAYING = {
  lyricsFont: 'default',
  lyricsSize: 'md',
  lyricsAlign: 'center',
  accent: 'white',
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

// System fonts only: nothing to download, and they work offline
export const LYRICS_FONT_OPTIONS = [
  { value: 'default', label: 'Default', stack: 'inherit' },
  { value: 'serif', label: 'Serif', stack: "Georgia, 'Times New Roman', serif" },
  { value: 'mono', label: 'Monospace', stack: "ui-monospace, 'Cascadia Code', Menlo, Consolas, monospace" },
  { value: 'rounded', label: 'Rounded', stack: "ui-rounded, 'Nunito', 'Trebuchet MS', 'Segoe UI', sans-serif" },
  { value: 'handwritten', label: 'Handwritten', stack: "'Segoe Script', 'Bradley Hand', 'Brush Script MT', cursive" },
];

export const LYRICS_SIZE_OPTIONS = [
  { value: 'sm', label: 'Small', scale: 0.8 },
  { value: 'md', label: 'Medium', scale: 1 },
  { value: 'lg', label: 'Large', scale: 1.25 },
  { value: 'xl', label: 'Extra large', scale: 1.5 },
];

export const LYRICS_ALIGN_OPTIONS = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
];

// color: null means "take it from the current song's cover"
export const ACCENT_OPTIONS = [
  { value: 'white', label: 'White', color: '#ffffff' },
  { value: 'amber', label: 'Amber', color: '#ffc857' },
  { value: 'mint', label: 'Mint', color: '#6fdc97' },
  { value: 'sky', label: 'Sky', color: '#8fb0ff' },
  { value: 'rose', label: 'Pink', color: '#ff8fa3' },
  { value: 'violet', label: 'Violet', color: '#c3a6ff' },
  { value: 'cover', label: 'Match cover', color: null },
];

export const BACKGROUND_OPTIONS = [
  { value: 'cover', label: 'Blurred cover' },
  { value: 'gradient', label: 'Gradient' },
  { value: 'black', label: 'Black' },
];

export const COVER_SIZE_OPTIONS = [
  { value: 'sm', label: 'Small', size: '36vh' },
  { value: 'md', label: 'Medium', size: '52vh' },
  { value: 'lg', label: 'Large', size: '64vh' },
];

export const ELEMENT_OPTIONS = [
  { id: 'title', label: 'Title' },
  { id: 'artist', label: 'Artist' },
  { id: 'album', label: 'Album' },
  { id: 'year', label: 'Year' },
  { id: 'format', label: 'File type (FLAC, MP3…)' },
  { id: 'genre', label: 'Genre' },
  { id: 'bitrate', label: 'Quality (kbps)' },
  { id: 'plays', label: 'Plays' },
];

// Audio visualizer styles
export const VISUALIZER_OPTIONS = [
  { value: 'bars', label: 'Bars', description: 'Classic equalizer' },
  { value: 'mirror', label: 'Mirror', description: 'Symmetric bars' },
  { value: 'wave', label: 'Wave', description: 'Live waveform' },
  { value: 'radial', label: 'Radial', description: 'Bars in a circle' },
  { value: 'area', label: 'Spectrum', description: 'Smoothed area' },
  { value: 'dots', label: 'Dots', description: 'Light matrix' },
];
