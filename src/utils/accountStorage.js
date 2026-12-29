import { getAuthState } from '../services/authStore.js';
import { dbDelete, dbGet, dbSet, deleteImage } from '../services/appDb.js';

// Everything stored on this device is scoped per account: keys end with the username (e.g. "settings:maria") in the
// local database (appDb.js), so each account keeps its own themes, sizes and equalizer.
export const SETTINGS_KEY = 'settings';
export const AUDIO_KEY = 'audio';
export const HISTORY_KEY = 'history';
export const ACTIVITY_KEY = 'activity';

// Navidrome usernames are case-insensitive, so "Maria" and "maria" are the same account
export const getAccountId = (username) => String(username ?? '').trim().toLowerCase();

export const getActiveAccountId = () => {
  const { session } = getAuthState();
  return session ? getAccountId(session.username) : null;
};

// Returns null without an active account, in which case nothing is read or written
export const getAccountKey = (baseKey, accountId = getActiveAccountId()) =>
  accountId ? `${baseKey}:${accountId}` : null;

export const readAccountJson = (baseKey) => {
  const key = getAccountKey(baseKey);
  return key ? dbGet(key) : null;
};

export const writeAccountJson = (baseKey, value) => {
  const key = getAccountKey(baseKey);
  if (key) dbSet(key, value);
};

// Deletes an account's local data: settings, history, encrypted password and uploaded images
export const removeAccountData = (accountId) => {
  [SETTINGS_KEY, AUDIO_KEY, HISTORY_KEY, ACTIVITY_KEY, 'vault'].forEach((baseKey) => dbDelete(`${baseKey}:${accountId}`));
  deleteImage(`banner:${accountId}`);
  deleteImage(`wallpaper:${accountId}`);
};
