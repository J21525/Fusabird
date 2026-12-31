// Sections of the settings dialog, in groups. keys: the settings that “Restore this section” puts back
export const SETTINGS_GROUPS = [
  {
    title: 'Your account',
    items: [
      { value: 'account', label: 'Account' },
      { value: 'data', label: 'Data', keys: ['useCache'] },
    ],
  },
  {
    title: 'Look',
    items: [
      {
        value: 'appearance',
        label: 'Appearance',
        keys: ['theme', 'oled', 'accent', 'bgColor', 'wallpaper', 'textSize', 'density', 'cardSize'],
      },
      { value: 'text', label: 'Text', keys: ['fontBody', 'fontHeading', 'fontPlayer', 'fontLyrics'] },
      { value: 'styles', label: 'Styles', keys: ['playerStyle', 'listStyle', 'coverShape', 'radius', 'motion'] },
    ],
  },
  {
    title: 'Playing',
    items: [
      { value: 'playback', label: 'Playback', keys: ['autoQueue', 'transcoding'] },
      {
        value: 'video',
        label: 'Video',
        keys: ['musicVideos', 'videoSize', 'videoShowInfo', 'videoQuality', 'videoLoadMode', 'audioWaitsVideo', 'videoWaitsAudio'],
      },
      { value: 'shortcuts', label: 'Shortcuts' },
    ],
  },
];

export const SETTINGS_SECTIONS = SETTINGS_GROUPS.flatMap((group) => group.items);
