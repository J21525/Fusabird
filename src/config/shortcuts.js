// Keyboard shortcuts.
// bindings: keys that trigger the action (event.key in lower case; shift: true when Shift is required).
// display: key shown in the button tooltip.
export const SHORTCUTS = {
  playPause: { name: 'Play / Pause', display: 'Space', bindings: [{ key: ' ' }, { key: 'k' }] },
  stop: { name: 'Stop', display: 'X', bindings: [{ key: 'x' }] },
  previous: { name: 'Previous track', display: 'P', bindings: [{ key: 'p' }, { key: 'arrowleft', shift: true }] },
  next: { name: 'Next track', display: 'N', bindings: [{ key: 'n' }, { key: 'arrowright', shift: true }] },
  shuffle: { name: 'Shuffle', display: 'S', bindings: [{ key: 's' }] },
  repeat: { name: 'Repeat', display: 'R', bindings: [{ key: 'r' }] },
  seekBack: { name: 'Back 10 s', display: '←', bindings: [{ key: 'arrowleft' }, { key: 'j' }] },
  seekForward: { name: 'Forward 10 s', display: '→', bindings: [{ key: 'arrowright' }, { key: 'l', shift: true }] },
  volumeUp: { name: 'Volume up', display: '↑', bindings: [{ key: 'arrowup' }] },
  volumeDown: { name: 'Volume down', display: '↓', bindings: [{ key: 'arrowdown' }] },
  mute: { name: 'Mute', display: 'M', bindings: [{ key: 'm' }] },
  favorite: { name: 'Add to favorites', display: 'F', bindings: [{ key: 'f' }] },
  nowPlaying: { name: 'Now playing screen', display: 'E', bindings: [{ key: 'e' }] },
  lyrics: { name: 'Lyrics', display: 'L', bindings: [{ key: 'l' }] },
  queue: { name: 'Queue', display: 'Q', bindings: [{ key: 'q' }] },
  video: { name: 'Toggle video / audio only', display: 'V', bindings: [{ key: 'v' }] },
  close: { name: 'Close now playing', display: 'Esc', bindings: [{ key: 'escape' }] },
};

const KEY_LABELS = { ' ': 'Space', arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓', escape: 'Esc' };

// Display text for a binding: "←", "Shift + P", "Space"...
export const bindingLabel = (binding) =>
  `${binding.shift ? 'Shift + ' : ''}${KEY_LABELS[binding.key] ?? binding.key.toUpperCase()}`;

export const shortcutOf = (action) => SHORTCUTS[action]?.display;

// Action bound to the pressed key, or null
export const findShortcutAction = (event) => {
  const key = event.key.toLowerCase();
  const entry = Object.entries(SHORTCUTS).find(([, shortcut]) =>
    shortcut.bindings.some((binding) => binding.key === key && Boolean(binding.shift) === event.shiftKey),
  );
  return entry ? entry[0] : null;
};

// Shortcuts must not fire while typing in a field
export const isTypingTarget = (target) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
