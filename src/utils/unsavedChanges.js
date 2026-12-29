import { dbDelete, dbGet, dbSet } from '../services/appDb.js';
import { getActiveAccountId } from './accountStorage.js';

// Parts of the account changed on this device that the server doesn't have yet: 'profile', 'settings', 'audio',
// 'image:banner', 'image:wallpaper'. The list is stored, so a change made offline or just before closing the page is
// sent the next time.
export const UNSAVED_KEY = 'unsaved';

const revisions = new Map(); // tells whether a part changed again while it was being sent
let listener = null;

export const onUnsaved = (callback) => {
  listener = callback;
};

const storageKey = (accountId) => `${UNSAVED_KEY}:${accountId}`;

export const readUnsaved = (accountId) => {
  const stored = dbGet(storageKey(accountId));
  return Array.isArray(stored) ? stored : [];
};

const write = (accountId, parts) =>
  parts.length > 0 ? dbSet(storageKey(accountId), parts) : dbDelete(storageKey(accountId));

export const getRevision = (part) => revisions.get(part) ?? 0;

export const markUnsaved = (parts, accountId = getActiveAccountId()) => {
  if (!accountId) return;
  parts.forEach((part) => revisions.set(part, getRevision(part) + 1));
  write(accountId, [...new Set([...readUnsaved(accountId), ...parts])]);
  listener?.();
};

export const markSaved = (part, accountId) => write(accountId, readUnsaved(accountId).filter((item) => item !== part));
