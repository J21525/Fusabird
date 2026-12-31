import { isValidAvatarId } from '../config/avatarOptions.js';
import { ACTIVITY_KEY, AUDIO_KEY, HISTORY_KEY, SETTINGS_KEY } from '../utils/accountStorage.js';
import { readProfiles, sanitizeProfile, saveProfiles } from '../utils/profileStorage.js';
import { cleanSettings } from '../utils/settingsStorage.js';
import { markUnsaved } from '../utils/unsavedChanges.js';
import { MAX_ACTIVITY, MAX_ENTRIES } from '../utils/listeningHistory.js';
import { dbFlush, dbGet, dbSet, getImageUrl, saveImage } from './appDb.js';
import { getAllSongs } from './musicService.js';
import { pushAccount } from './accountSync.js';
import { syncHistory } from './historySync.js';
import { t } from '../i18n/index.js';

// Copy of an account's data as a JSON file: a backup, and the way to move it to another server.
// Tokens and the encrypted password are never included. Data that can be produced again (covers, thumbnails, video catalog and analysis) is left out.

const FORMAT = 'fusabird-account';
const OLD_FORMAT = 'mixvault-account'; // files saved before 3.0.1
const VERSION = 1;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const IMAGE_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const PAGE_SIZE = 500;

const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const readImage = async (id) => {
  const url = getImageUrl(id);
  if (!url) return null;
  return blobToDataUrl(await (await fetch(url)).blob());
};

/* Export */

export const createBackup = async (profile) => {
  const { accountId } = profile;
  const backup = {
    format: FORMAT,
    version: VERSION,
    createdAt: new Date().toISOString(),
    profile,
    settings: dbGet(`${SETTINGS_KEY}:${accountId}`),
    audio: dbGet(`${AUDIO_KEY}:${accountId}`),
    history: dbGet(`${HISTORY_KEY}:${accountId}`) ?? [],
    activity: dbGet(`${ACTIVITY_KEY}:${accountId}`) ?? [],
    images: {
      banner: await readImage(`banner:${accountId}`),
      wallpaper: await readImage(`wallpaper:${accountId}`),
    },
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

const tagKey = (...parts) => parts.map((part) => String(part ?? '').normalize('NFC').trim().toLowerCase()).join('\u0000');

// Every server assigns its own song ids, so plays are matched to this library: by id, by tags, and lastly without the album
const loadSongFinder = async () => {
  const byId = new Map();
  const byTags = new Map();
  const byTitle = new Map();
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await getAllSongs(offset, PAGE_SIZE);
    page.forEach((song) => {
      byId.set(song.id, song);
      byTags.set(tagKey(song.title, song.artist, song.album), song);
      byTitle.set(tagKey(song.title, song.artist), song);
    });
    if (page.length < PAGE_SIZE) break;
  }
  return (entry) =>
    byId.get(entry.s) ?? byTags.get(tagKey(entry.t, entry.a, entry.b)) ?? byTitle.get(tagKey(entry.t, entry.a)) ?? null;
};

const mergeByDate = (current, incoming, keyOf, limit) => {
  const merged = new Map();
  [...incoming, ...current].forEach((entry) => merged.set(`${entry.ts}:${keyOf(entry)}`, entry));
  return [...merged.values()].sort((a, b) => a.ts - b.ts).slice(-limit);
};

// Restores into the signed-in account. Plays are added to the existing ones, so repeating it duplicates nothing.
// The app must be reloaded afterwards: open screens still hold the previous data.
export const restoreBackup = async (backup, activeProfile) => {
  const { accountId } = activeProfile;

  // First, the only step that can fail: nothing has been changed yet if the server doesn't answer
  const findSong = backup.history.length > 0 ? await loadSongFinder() : null;
  const missing = new Set();
  const history = backup.history.map((entry) => {
    const song = findSong(entry);
    if (!song) {
      missing.add(entry.s);
      return entry; // still counts in the statistics
    }
    return { ...entry, s: song.id, ai: song.artistId ?? null, bi: song.albumId ?? null };
  });

  const images = {};
  for (const name of ['banner', 'wallpaper']) {
    if (backup.images[name]) {
      images[name] = `${name}:${accountId}`;
      await saveImage(images[name], await (await fetch(backup.images[name])).blob());
    }
  }

  if (backup.settings) {
    const settings = { ...backup.settings };
    if (settings.wallpaper === 'custom' && !images.wallpaper) settings.wallpaper = 'none';
    dbSet(`${SETTINGS_KEY}:${accountId}`, settings);
  }
  if (backup.audio) dbSet(`${AUDIO_KEY}:${accountId}`, backup.audio);
  dbSet(
    `${HISTORY_KEY}:${accountId}`,
    mergeByDate(dbGet(`${HISTORY_KEY}:${accountId}`) ?? [], history, (entry) => tagKey(entry.t, entry.a), MAX_ENTRIES),
  );
  dbSet(
    `${ACTIVITY_KEY}:${accountId}`,
    mergeByDate(dbGet(`${ACTIVITY_KEY}:${accountId}`) ?? [], backup.activity, (entry) => entry.id, MAX_ACTIVITY),
  );

  if (backup.profile) {
    const { alias, avatarId, customImage, bio, color, bannerImageId } = backup.profile;
    const banner = bannerImageId?.startsWith('builtin:') ? bannerImageId : (images.banner ?? null);
    saveProfiles(
      readProfiles().map((profile) =>
        profile.accountId === accountId
          ? { ...profile, alias, avatarId: isValidAvatarId(avatarId) ? avatarId : profile.avatarId, customImage, bio, color, bannerImageId: banner }
          : profile,
      ),
    );
  }
  markUnsaved(
    [
      backup.profile && 'profile',
      backup.settings && 'settings',
      backup.audio && 'audio',
      images.banner && 'image:banner',
      images.wallpaper && 'image:wallpaper',
    ].filter(Boolean),
    accountId,
  );
  await pushAccount();
  await syncHistory(); // the restored plays go to the server
  await dbFlush();
  return { plays: history.length, missingSongs: missing.size };
};
