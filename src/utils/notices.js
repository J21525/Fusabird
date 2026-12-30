// Short messages at the bottom of the screen, with an optional way to undo what was just done.
// Only the latest one is shown.
let notice = null;
let lastId = 0;
const listeners = new Set();

const setNotice = (value) => {
  notice = value;
  listeners.forEach((listener) => listener());
};

export const subscribeToNotices = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const getNotice = () => notice;

// scope: what the message is about, so it can be withdrawn when undoing would no longer make sense
export const showNotice = (text, { onUndo, scope } = {}) => {
  lastId += 1;
  setNotice({ id: lastId, text, onUndo, scope });
};

export const dismissNotice = (scope) => {
  if (notice && (!scope || notice.scope === scope)) setNotice(null);
};
