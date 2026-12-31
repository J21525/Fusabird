import { localized, t } from '../i18n/index.js';

// What the options of now playing change (see NowPlayingOptions.jsx)
export const NOW_PLAYING_KEYS = ['nowPlaying', 'fontLyrics', 'musicVideos', 'videoSize', 'videoShowInfo'];

// Sections of the settings dialog, in groups. keys: the settings that “Restore this section” puts back
export const SETTINGS_GROUPS = localized(() => [
  {
    title: t('Your account'),
    items: [
      { value: 'account', label: t('Account') },
      { value: 'data', label: t('Data'), keys: ['useCache'] },
    ],
  },
  {
    title: t('Look'),
    items: [
      {
        value: 'appearance',
        label: t('Appearance'),
        keys: ['theme', 'oled', 'accent', 'bgColor', 'wallpaper', 'textSize', 'density', 'cardSize'],
      },
      { value: 'layout', label: t('Personalization'), keys: ['sectionPlace', 'sectionsByPage', 'pagePlaces'] },
      { value: 'text', label: t('Text'), keys: ['fontBody', 'fontHeading', 'fontPlayer', 'fontLyrics'] },
      { value: 'styles', label: t('Styles'), keys: ['playerStyle', 'listStyle', 'coverShape', 'radius', 'motion'] },
    ],
  },
  {
    title: t('Playing'),
    items: [
      { value: 'nowPlaying', label: t('Now playing'), keys: NOW_PLAYING_KEYS },
      { value: 'playback', label: t('Playback'), keys: ['autoQueue', 'transcoding'] },
      {
        value: 'video',
        label: t('Video'),
        keys: ['musicVideos', 'videoSize', 'videoShowInfo', 'videoQuality', 'videoLoadMode', 'audioWaitsVideo', 'videoWaitsAudio'],
      },
      { value: 'shortcuts', label: t('Shortcuts'), keys: ['keyboardNavigation'] },
    ],
  },
]);

export const SETTINGS_SECTIONS = SETTINGS_GROUPS.flatMap((group) => group.items);
