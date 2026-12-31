import { localized, t } from '../i18n/index.js';

// Path where the server offers the videos
export const MUSIC_VIDEOS_URL = '/music-videos';

// Manual sync adjustment, in seconds
export const SYNC_ADJUST_STEPS = [-1, -0.1, 0.1, 1];

// Video size in the left column, as a multiplier of the cover width
export const VIDEO_SIZE_OPTIONS = localized(() => [
  { value: 'small', label: t('Small'), scale: 1.3 },
  { value: 'normal', label: t('Normal'), scale: 1.7 },
  { value: 'large', label: t('Large'), scale: 2.2 },
]);

export const VIDEO_QUALITY_OPTIONS = localized(() => [
  { value: 'auto', label: t('Automatic') },
  { value: 'original', label: t('Original') },
  { value: 'medium', label: '720p' },
  { value: 'saver', label: t('Data saver') },
]);

export const VIDEO_LOAD_OPTIONS = localized(() => [
  { value: 'auto', label: t('Automatic') },
  { value: 'always', label: t('Always') },
  { value: 'manual', label: t('Manual') },
]);
