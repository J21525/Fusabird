import { DEFAULT_AVATAR_ID } from '../config/authConfig.js';
import { getAccountId, IMAGE_KINDS } from '../utils/accountStorage.js';
import { sanitizeProfile } from '../utils/profileStorage.js';
import { cleanSettings } from '../utils/settingsStorage.js';
import { fromServer, pushAccount, toServer } from './accountSync.js';
import { addUserHistory, getUserHistory, getUserImage, getUserProfile, saveUserImage, updateUserProfile } from './adminService.js';
import { syncHistory } from './historySync.js';
import { t } from '../i18n/index.js';

// Copy of an account's data as a JSON file: a backup, and the way to move it to another server. Only administrators can
// download or restore it, and it always comes from the server and goes to it.
// Tokens and the encrypted password are never included. Data that can be produced again (covers, thumbnails, video catalog and analysis) is left out.

const FORMAT = 'fusabird-account';
const OLD_FORMAT = 'mixvault-account'; // files saved before 3.0.1
const VERSION = 1;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const IMAGE_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const CHUNK = 500;

const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

// The changes this browser hasn't sent yet, if it is the account in use
const sendPending = async () => {
  await pushAccount();
  await syncHistory();
};

/* Export */

const EMPTY_PROFILE = { alias: '', avatarId: DEFAULT_AVATAR_ID, photo: null, bio: '', color: null, banner: null };

// user: one of getUsers(). isSelf: it is the account in use
export const createBackup = async (user, isSelf) => {
  if (isSelf) await sendPending();
  const accountId = getAccountId(user.username);
  const [server, history] = await Promise.all([getUserProfile(user.id), getUserHistory(user.id)]);
  const images = await Promise.all(
    IMAGE_KINDS.map(async (kind) => [kind, server.images[kind] ? await blobToDataUrl(await getUserImage(user.id, kind)) : null]),
  );
  const backup = {
    format: FORMAT,
    version: VERSION,
    createdAt: new Date().toISOString(),
    profile: { accountId, username: server.username, ...fromServer(server.profile ?? EMPTY_PROFILE, accountId) },
    settings: server.settings,
    audio: server.audio,
    history: cleanHistory(history.plays).reverse(), // the oldest first
    activity: cleanActivity(history.playlists).reverse(),
    images: Object.fromEntries(images),
  };
  return new Blob([JSON.stringify(backup)], { type: 'application/json' });
};

/* Reading. The file may come from anywhere, so every field is checked. */

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const text = (value) => (typeof value === 'string' ? value.slice(0, 500) : '');
const idOrNull = (value) => (typeof value === 'string' && value ? value.slice(0, 100) : null);
const numberOrNull = (value) => (Number.isFinite(value) ? value : null);
const isValidDate = (value) => Number.isFinite(value) && value > 0;

const cleanHistory = (list) =>
  (Array.isArray(list) ? list : [])
    .filter((entry) => isObject(entry) && idOrNull(entry.s) && isValidDate(entry.ts))
    .map((entry) => ({
      s: idOrNull(entry.s),
      t: text(entry.t),
      a: text(entry.a),
      ai: idOrNull(entry.ai),
      b: text(entry.b),
      bi: idOrNull(entry.bi),
      g: text(entry.g) || null,
      y: numberOrNull(entry.y),
      d: numberOrNull(entry.d) ?? 0,
      ts: entry.ts,
    }));

const cleanActivity = (list) =>
  (Array.isArray(list) ? list : [])
    .filter((entry) => isObject(entry) && idOrNull(entry.id) && isValidDate(entry.ts))
    .map((entry) => ({ id: idOrNull(entry.id), name: text(entry.name), ts: entry.ts }));

const cleanImage = (value) => (typeof value === 'string' && IMAGE_PATTERN.test(value) ? value : null);

export const readBackup = async (file) => {
  if (file.size > MAX_FILE_BYTES) throw new Error(t('The file is too large to be a Fusabird backup.'));
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error(t("The file couldn't be read. Choose one downloaded from Fusabird."));
  }
  if (!isObject(data) || ![FORMAT, OLD_FORMAT].includes(data.format)) throw new Error(t('This is not a Fusabird backup.'));
  if (data.version !== VERSION) throw new Error(t('This backup comes from a newer version of Fusabird. Update this one first.'));
  return {
    createdAt: Date.parse(data.createdAt) || null,
    profile: sanitizeProfile(data.profile),
    settings: isObject(data.settings) ? cleanSettings(data.settings) : null,
    audio: isObject(data.audio) ? data.audio : null,
    history: cleanHistory(data.history),
    activity: cleanActivity(data.activity),
    images: { banner: cleanImage(data.images?.banner), wallpaper: cleanImage(data.images?.wallpaper) },
  };
};

/* Restore */

// Restores into the account of `user`. Plays are added to the existing ones, so repeating it duplicates nothing.
// Returns how many plays it had and how many are of songs that this library doesn't have, which can't be kept.
export const restoreBackup = async (backup, user, isSelf) => {
  if (isSelf) await sendPending(); // sent later, it would replace what is restored

  const images = Object.entries(backup.images).filter(([, image]) => image);
  for (const [kind, image] of images) await saveUserImage(user.id, kind, await (await fetch(image)).blob());
  const hasImage = (kind) => images.some(([name]) => name === kind);

  const changes = {};
  if (backup.profile) {
    const profile = toServer(backup.profile);
    changes.profile = { ...profile, banner: profile.banner === 'custom' && !hasImage('banner') ? null : profile.banner };
  }
  if (backup.settings) {
    const isLost = backup.settings.wallpaper === 'custom' && !hasImage('wallpaper');
    changes.settings = isLost ? { ...backup.settings, wallpaper: 'none' } : backup.settings;
  }
  if (backup.audio) changes.audio = backup.audio;
  await updateUserProfile(user.id, changes);

  const { history, activity } = backup;
  let missing = 0;
  for (let start = 0; start < Math.max(history.length, activity.length); start += CHUNK) {
    const sent = { plays: history.slice(start, start + CHUNK), playlists: activity.slice(start, start + CHUNK) };
    missing += (await addUserHistory(user.id, sent)).missing.length;
  }
  return { plays: history.length, missing };
};
