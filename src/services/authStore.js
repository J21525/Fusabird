// Navidrome session store. A plain module rather than a component, so the HTTP clients can read the current
// session without depending on React.
//
// Security:
// - The password is never kept here or in any storage. Only the tokens Navidrome issues at sign-in are
//   (JWT + Subsonic token/salt).
// - Sessions live in sessionStorage by default and are cleared with the tab. localStorage is only used
//   when the user chooses to stay signed in.

const SESSION_KEY = 'ytm-session-v1';

const getStorage = (name) => {
  try {
    return window[name];
  } catch {
    return null; // access blocked (strict private mode, etc.)
  }
};

const isValidSession = (value) =>
  Boolean(
    value &&
      typeof value === 'object' &&
      typeof value.username === 'string' &&
      value.username &&
      typeof value.token === 'string' &&
      typeof value.subsonicSalt === 'string' &&
      typeof value.subsonicToken === 'string',
  );

const readFrom = (storage) => {
  try {
    const parsed = JSON.parse(storage?.getItem(SESSION_KEY) ?? 'null');
    return isValidSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const writeTo = (storage, session) => {
  try {
    storage?.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // No storage: the session lasts until the page is closed
  }
};

const removeFrom = (storage) => {
  try {
    storage?.removeItem(SESSION_KEY);
  } catch {
    // Nothing to delete
  }
};

// "state" gets a new reference on every change so useSyncExternalStore can detect it
let state = {
  session: readFrom(getStorage('sessionStorage')) ?? readFrom(getStorage('localStorage')),
  endReason: null, // 'signed_out' | 'expired' | null
};

const listeners = new Set();

const setState = (nextState) => {
  state = nextState;
  listeners.forEach((listener) => listener());
};

const persist = (session) => {
  const target = getStorage(session.remember ? 'localStorage' : 'sessionStorage');
  const other = getStorage(session.remember ? 'sessionStorage' : 'localStorage');
  removeFrom(other);
  writeTo(target, session);
};

export const getAuthState = () => state;

export const getSession = () => state.session;

export const subscribeAuth = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const startSession = (session) => {
  persist(session);
  setState({ session, endReason: null });
};

// Navidrome renews the JWT periodically; store the new one silently
export const refreshToken = (token) => {
  if (!state.session || state.session.token === token) return;
  const session = { ...state.session, token };
  persist(session);
  state = { ...state, session };
};

export const endSession = (reason = 'signed_out') => {
  removeFrom(getStorage('sessionStorage'));
  removeFrom(getStorage('localStorage'));
  setState({ session: null, endReason: reason });
};

// Called when the server rejects the credentials or the token has expired
export const invalidateSession = () => {
  if (state.session) endSession('expired');
};
