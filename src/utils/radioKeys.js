const STEPS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

// Arrow keys in every group of options (role="radiogroup"), as in the browser's own radio buttons.
// Groups with data-manual only move the focus, because one of their options opens a file.
export const installRadioKeys = () => {
  document.addEventListener(
    'keydown',
    (event) => {
      const step = STEPS[event.key];
      const option = step && event.target.closest?.('[role="radio"]');
      const group = option?.closest('[role="radiogroup"]');
      if (!group || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault(); // also keeps the arrows from changing the volume (see useShortcuts.js)
      const options = [...group.querySelectorAll('[role="radio"]:not(:disabled)')];
      const next = options[(options.indexOf(option) + step + options.length) % options.length];
      next.focus();
      if (!('manual' in group.dataset)) next.click();
    },
    true,
  );
};
