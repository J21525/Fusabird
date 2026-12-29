import { DEFAULT_NOW_PLAYING } from '../config/nowPlayingOptions.js';
import { DEFAULT_TRANSCODING } from '../config/transcodingOptions.js';
import { getImageUrl } from '../services/appDb.js';
import { WALLPAPERS, wallpaperToCss } from '../config/wallpapers.js';
import { SETTINGS_KEY, getActiveAccountId, readAccountJson, writeAccountJson } from './accountStorage.js';
import { markUnsaved } from './unsavedChanges.js';
import {
  CARD_SIZE_OPTIONS,
  COVER_SHAPE_OPTIONS,
  DEFAULT_SETTINGS,
  DENSITY_OPTIONS,
  FONT_OPTIONS,
  RADIUS_OPTIONS,
  TEXT_SIZE_OPTIONS,
} from '../config/settingsOptions.js';

// Settings are stored per account (see accountStorage.js) and sent to the server (see accountSync.js).
// Defaults are used without an active account.
export const readStoredSettings = () => {
  const stored = readAccountJson(SETTINGS_KEY);
  if (!stored || typeof stored !== 'object') return { ...DEFAULT_SETTINGS };
  // Now-playing settings are a nested object, merged level by level so new options
  // get their default value in previously saved settings.
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    nowPlaying: {
      ...DEFAULT_NOW_PLAYING,
      ...stored.nowPlaying,
      elements: { ...DEFAULT_NOW_PLAYING.elements, ...stored.nowPlaying?.elements },
    },
    transcoding: {
      ...DEFAULT_TRANSCODING,
      ...stored.transcoding,
      types: { ...DEFAULT_TRANSCODING.types, ...stored.transcoding?.types },
    },
  };
};

// Known options only, with the type they are supposed to have
export const cleanSettings = (value) =>
  Object.fromEntries(
    Object.entries(value ?? {}).filter(([key, item]) => key in DEFAULT_SETTINGS && typeof item === typeof DEFAULT_SETTINGS[key]),
  );

export const saveSettings = (settings) => {
  if (JSON.stringify(settings) === JSON.stringify(readStoredSettings())) return;
  writeAccountJson(SETTINGS_KEY, settings);
  markUnsaved(['settings']);
};

const findOption = (options, value) => options.find((option) => option.value === value) ?? options[1] ?? options[0];

/* Color */

const isHexColor = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

// Relative luminance (0 black … 1 white), to pick legible text over a color
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((index) => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const CUSTOM_PROPERTIES = ['--accent', '--accent-soft', '--on-accent', '--bg-app', '--bg-chrome', '--wallpaper-image'];

// Maps the settings to attributes and CSS variables on <html>
export const applySettingsToDocument = (settings) => {
  const root = document.documentElement;
  CUSTOM_PROPERTIES.forEach((property) => root.style.removeProperty(property));

  // Custom background: light ones use the light palette so text stays legible
  const customBg = isHexColor(settings.bgColor) ? settings.bgColor : null;
  if (customBg) {
    root.dataset.theme = luminance(customBg) > 0.45 ? 'light' : settings.theme === 'light' ? 'dark' : settings.theme;
    root.style.setProperty('--bg-app', customBg);
    root.style.setProperty('--bg-chrome', customBg);
  } else {
    root.dataset.theme = settings.theme;
  }

  if (isHexColor(settings.accent)) {
    root.style.setProperty('--accent', settings.accent);
    root.style.setProperty('--accent-soft', settings.accent);
    root.style.setProperty('--on-accent', luminance(settings.accent) > 0.45 ? '#000000' : '#ffffff');
  }

  root.style.setProperty('--text-scale', String(findOption(TEXT_SIZE_OPTIONS, settings.textSize).scale));

  const density = findOption(DENSITY_OPTIONS, settings.density);
  root.style.setProperty('--row-pad-y', `${density.rowPadY}px`);
  root.style.setProperty('--row-cover', `${density.rowCover}px`);

  const cardSize = findOption(CARD_SIZE_OPTIONS, settings.cardSize);
  root.style.setProperty('--card-min', `${cardSize.min}px`);
  root.style.setProperty('--card-width', `${cardSize.width}px`);

  // Fonts by area
  const fontStack = (value) => (FONT_OPTIONS.find((font) => font.value === value) ?? FONT_OPTIONS[0]).stack;
  root.style.setProperty('--font-body', fontStack(settings.fontBody));
  root.style.setProperty('--font-heading', fontStack(settings.fontHeading));
  root.style.setProperty('--font-player', fontStack(settings.fontPlayer));
  root.style.setProperty('--font-lyrics', fontStack(settings.fontLyrics));

  // Styles (the rules live in customization.css)
  root.dataset.playerStyle = settings.playerStyle;
  root.dataset.listStyle = settings.listStyle;
  root.dataset.motion = settings.motion;
  root.style.setProperty('--cover-radius', (COVER_SHAPE_OPTIONS.find((shape) => shape.value === settings.coverShape) ?? COVER_SHAPE_OPTIONS[1]).radius);
  root.style.setProperty('--radius-ui', (RADIUS_OPTIONS.find((option) => option.value === settings.radius) ?? RADIUS_OPTIONS[1]).radius);

  // Wallpaper: a built-in SVG or an uploaded photo from the local database
  let wallpaperCss = null;
  if (settings.wallpaper === 'custom') {
    const accountId = getActiveAccountId();
    const url = accountId ? getImageUrl(`wallpaper:${accountId}`) : null;
    wallpaperCss = url ? `url("${url}")` : null;
  } else {
    const wallpaper = WALLPAPERS.find((item) => item.id === settings.wallpaper);
    if (wallpaper) wallpaperCss = wallpaperToCss(wallpaper);
  }
  if (wallpaperCss) root.style.setProperty('--wallpaper-image', wallpaperCss);
  root.dataset.wallpaper = wallpaperCss ? 'on' : 'off';
};
