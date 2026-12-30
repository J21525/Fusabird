// Path where the server offers the videos
export const MUSIC_VIDEOS_URL = '/music-videos';

// Manual sync adjustment, in seconds
export const SYNC_ADJUST_STEPS = [-1, -0.1, 0.1, 1];

// Video size in the left column, as a multiplier of the cover width
export const VIDEO_SIZE_OPTIONS = [
  { value: 'small', label: 'Small', scale: 1.3 },
  { value: 'normal', label: 'Normal', scale: 1.7 },
  { value: 'large', label: 'Large', scale: 2.2 },
];

export const VIDEO_QUALITY_OPTIONS = [
  { value: 'auto', label: 'Automatic' },
  { value: 'original', label: 'Original' },
  { value: 'medium', label: '720p' },
  { value: 'saver', label: 'Data saver' },
];

export const VIDEO_LOAD_OPTIONS = [
  { value: 'auto', label: 'Automatic' },
  { value: 'always', label: 'Always' },
  { value: 'manual', label: 'Manual' },
];
