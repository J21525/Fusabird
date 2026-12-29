import { ACTIVITY_KEY, HISTORY_CURSOR_KEY, HISTORY_KEY, getActiveAccountId } from '../utils/accountStorage.js';
import { MAX_ACTIVITY, isPending, mergeActivity, mergeHistory, playKey } from '../utils/listeningHistory.js';
import { apiClient } from './apiClient.js';
import { dbGet, dbSet } from './appDb.js';
import { getSession } from './authStore.js';

// Keeps this browser's copy of the listening history equal to the server's, where every device's plays end up:
//  - plays that only this browser has are uploaded (from before 2.2.0, a restored backup, or while offline);
//  - the ones added since the last time are downloaded.
// Plays are normally registered on the server by the scrobble, as they happen.

const CHUNK = 500;
const TIMEOUT_MS = 20_000;

const readList = (key, accountId) => {
  const stored = dbGet(`${key}:${accountId}`);
  return Array.isArray(stored) ? stored : [];
};

// As if the server had never seen them
const forgetServer = (entries) =>
  entries.map((entry) => {
    const copy = { ...entry };
    delete copy.n;
    delete copy.x;
    return copy;
  });

class AccountChanged extends Error {}

const upload = async (accountId, request) => {
  const uploaded = new Set();
  const missing = new Set();
  const plays = readList(HISTORY_KEY, accountId).filter((entry) => isPending(entry));
  const playlists = readList(ACTIVITY_KEY, accountId).filter((entry) => !entry.n).slice(-MAX_ACTIVITY);
  for (let start = 0; start < plays.length || (start === 0 && playlists.length > 0); start += CHUNK) {
    const chunk = plays.slice(start, start + CHUNK);
    const { data } = await request({
      method: 'post',
      data: { now: Date.now(), plays: chunk, playlists: start === 0 ? playlists : [] },
    });
    const positions = new Set(data.missing);
    chunk.forEach((entry, index) => (positions.has(index) ? missing : uploaded).add(playKey(entry)));
  }
  return { uploaded, missing, playlists };
};

const run = async () => {
  const accountId = getActiveAccountId();
  if (!accountId || getSession()?.isGuest) return false;
  // Nothing of one account may ever be sent to, or saved for, another
  const request = async (config) => {
    if (getActiveAccountId() !== accountId) throw new AccountChanged();
    const response = await apiClient.request({ url: '/me/history', timeout: TIMEOUT_MS, ...config });
    if (getActiveAccountId() !== accountId) throw new AccountChanged();
    return response;
  };
  const cursorKey = `${HISTORY_CURSOR_KEY}:${accountId}`;

  let sent = await upload(accountId, request);
  let { data } = await request({ method: 'get', params: { after: dbGet(cursorKey) ?? 0 } });
  if (data.reset) {
    // Another database (new or restored): it gets everything this browser has
    dbSet(`${HISTORY_KEY}:${accountId}`, forgetServer(readList(HISTORY_KEY, accountId)));
    dbSet(`${ACTIVITY_KEY}:${accountId}`, forgetServer(readList(ACTIVITY_KEY, accountId)));
    dbSet(cursorKey, 0);
    sent = await upload(accountId, request);
    ({ data } = await request({ method: 'get', params: { after: 0 } }));
  }

  // Read again: something may have been played in the meantime
  const activity = mergeActivity(readList(ACTIVITY_KEY, accountId), data.playlists, sent.playlists);
  dbSet(`${ACTIVITY_KEY}:${accountId}`, activity);
  if (data.plays.length === 0 && sent.uploaded.size === 0 && sent.missing.size === 0) return false;
  dbSet(`${HISTORY_KEY}:${accountId}`, mergeHistory(readList(HISTORY_KEY, accountId), data.plays, sent));
  dbSet(cursorKey, data.last);
  return true;
};

let running = null;

// Returns whether there were changes. Never rejects: what couldn't be sent is sent the next time.
export const syncHistory = () => {
  running ??= run()
    .catch((error) => {
      if (!(error instanceof AccountChanged)) console.error("The listening history couldn't be synced yet", error);
      return false;
    })
    .finally(() => {
      running = null;
    });
  return running;
};
