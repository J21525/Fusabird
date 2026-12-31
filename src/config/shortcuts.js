import { localized, t } from '../i18n/index.js';

// Keyboard shortcuts.
// bindings: keys that trigger the action (event.key in lower case; shift: true when Shift is required).
// display: key shown in the button tooltip.
export const SHORTCUTS = localized(() => ({
  playPause: { name: t('Play / Pause'), display: t('Space'), bindings: [{ key: ' ' }, { key: 'k' }] },
  stop: { name: t('Stop'), display: 'X', bindings: [{ key: 'x' }] },
  previous: { name: t('Previous track'), display: 'P', bindings: [{ key: 'p' }, { key: 'arrowleft', shift: true }] },
  next: { name: t('Next track'), display: 'N', bindings: [{ key: 'n' }, { key: 'arrowright', shift: true }] },
  shuffle: { name: t('Shuffle'), display: 'S', bindings: [{ key: 's' }] },
  repeat: { name: t('Repeat'), display: 'R', bindings: [{ key: 'r' }] },
  seekBack: { name: t('Back 10 s'), display: '←', bindings: [{ key: 'arrowleft' }, { key: 'j' }] },
  seekForward: { name: t('Forward 10 s'), display: '→', bindings: [{ key: 'arrowright' }, { key: 'l', shift: true }] },
  volumeUp: { name: t('Volume up'), display: '↑', bindings: [{ key: 'arrowup' }] },
  volumeDown: { name: t('Volume down'), display: '↓', bindings: [{ key: 'arrowdown' }] },
  mute: { name: t('Mute'), display: 'M', bindings: [{ key: 'm' }] },
  favorite: { name: t('Add to favorites'), display: 'F', bindings: [{ key: 'f' }] },
  nowPlaying: { name: t('Now playing screen'), display: 'E', bindings: [{ key: 'e' }] },
  lyrics: { name: t('Lyrics'), display: 'L', bindings: [{ key: 'l' }] },
  queue: { name: t('Queue'), display: 'Q', bindings: [{ key: 'q' }] },
  video: { name: t('Toggle video / audio only'), display: 'V', bindings: [{ key: 'v' }] },
  close: { name: t('Close now playing'), display: 'Esc', bindings: [{ key: 'escape' }] },
}));

const KEY_LABELS = localized(() => ({ ' ': t('Space'), arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓', escape: 'Esc' }));

// Display text for a binding: "←", "Shift + P", "Space"...
export const bindingLabel = (binding) =>
  `${binding.shift ? t('Shift + ') : ''}${KEY_LABELS[binding.key] ?? binding.key.toUpperCase()}`;

export const shortcutOf = (action) => SHORTCUTS[action]?.display;

// Action bound to the pressed key, or null
export const findShortcutAction = (event) => {
  const key = event.key.toLowerCase();
  const entry = Object.entries(SHORTCUTS).find(([, shortcut]) =>
    shortcut.bindings.some((binding) => binding.key === key && Boolean(binding.shift) === event.shiftKey),
  );
  return entry ? entry[0] : null;
};

const NOT_TEXT = /^(button|checkbox|color|file|radio|range|reset|submit)$/;

// Where Space writes a space
export const isTextField = (target) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.tagName === 'TEXTAREA' || (target.tagName === 'INPUT' && !NOT_TEXT.test(target.type)));

// Shortcuts must not fire while typing in a field
export const isTypingTarget = (target) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
