// Music videos: files in /MusicVideos (next to /src), matched to songs by name.
// The web server exposes the folder at this path (see nginx.conf and vite.config.js).
export const MUSIC_VIDEOS_URL = '/music-videos';

// Formats browsers play natively. .mkv and .avi are not supported and must be converted to .mp4.
export const VIDEO_EXTENSIONS = ['mp4', 'm4v', 'webm', 'mov'];

// Manual sync adjustment, stored per file on this device
export const SYNC_ADJUST_STEPS = [-1, -0.1, 0.1, 1];

// Video size in the left column, as a multiplier of the cover width
export const VIDEO_SIZE_OPTIONS = [
  { value: 'small', label: 'Small', scale: 1.3 },
  { value: 'normal', label: 'Normal', scale: 1.7 },
  { value: 'large', label: 'Large', scale: 2.2 },
];

export const VIDEO_QUALITY_OPTIONS = [
  { value: 'auto', label: 'Automatic' },
  { value: 'saver', label: 'Data saver' },
  { value: 'original', label: 'Original' },
];

export const VIDEO_LOAD_OPTIONS = [
  { value: 'auto', label: 'Automatic' },
  { value: 'always', label: 'Always' },
  { value: 'manual', label: 'Manual' },
];
