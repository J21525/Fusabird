import { DEFAULT_AVATAR_ID } from '../config/authConfig.js';
import { DEFAULT_AUDIO_PREFS } from '../config/audioOptions.js';
import { DEFAULT_SETTINGS } from '../config/settingsOptions.js';
import { AUDIO_KEY, IMAGE_KINDS, IMAGE_VERSIONS_KEY, SETTINGS_KEY, getActiveAccountId } from '../utils/accountStorage.js';
import { readAudioPrefs } from '../utils/audioPrefs.js';
import { readProfiles } from '../utils/profileStorage.js';
import { cleanSettings, readStoredSettings } from '../utils/settingsStorage.js';
import { getRevision, markSaved, markUnsaved, onUnsaved, readUnsaved } from '../utils/unsavedChanges.js';
import { apiClient } from './apiClient.js';
import { dbGet, dbSet, deleteImage, getImageUrl, saveImage } from './appDb.js';
import { getSession } from './authStore.js';

// The profile, settings and photos live on the server, so they are the same on every device. This browser keeps a copy
// that the rest of the app reads synchronously:
//  - pullAccount() brings the server's version when the app opens;
//  - every local change is marked as unsaved and sent shortly after.

const PULL_TIMEOUT_MS = 6000;
const PUSH_DELAY_MS = 800;

const imageId = (kind, accountId) => `${kind}:${accountId}`;
const readVersions = (accountId) => dbGet(`${IMAGE_VERSIONS_KEY}:${accountId}`) ?? {};
const writeVersion = (accountId, kind, version) =>
  dbSet(`${IMAGE_VERSIONS_KEY}:${accountId}`, { ...readVersions(accountId), [kind]: version });

/* Profile: the server says which banner is used; the uploaded photo travels separately */

export const toServer = ({ alias, avatarId, customImage, bio, color, bannerImageId }) => ({
  alias,
  avatarId,
  photo: customImage,
  bio,
  color,
  banner: !bannerImageId || bannerImageId.startsWith('builtin:') ? bannerImageId : 'custom',
});

export const fromServer = ({ alias, avatarId, photo, bio, color, banner }, accountId) => ({
  alias,
  avatarId,
  customImage: photo,
  bio,
  color,
  bannerImageId: banner === 'custom' ? imageId('banner', accountId) : banner,
});

const findProfile = (accountId) => readProfiles().find((profile) => profile.accountId === accountId);

/* First time: what this browser already had is uploaded, unless it is all defaults */

const IGNORED_SETTINGS = ['wallpaperRev'];

const isProfileCustomized = (profile) =>
  Boolean(
    profile &&
      (profile.alias || profile.customImage || profile.bio || profile.color || profile.bannerImageId || profile.avatarId !== DEFAULT_AVATAR_ID),
  );

const differs = (value, defaults) =>
  Object.keys(defaults).some((key) => !IGNORED_SETTINGS.includes(key) && JSON.stringify(value[key]) !== JSON.stringify(defaults[key]));

const findFirstUpload = (server, accountId) => {
  const parts = [];
  if (!server.profile && isProfileCustomized(findProfile(accountId))) {
    parts.push('profile');
    if (getImageUrl(imageId('banner', accountId))) parts.push('image:banner');
  }
  if (!server.settings && differs(readStoredSettings(), DEFAULT_SETTINGS)) {
    parts.push('settings');
    if (getImageUrl(imageId('wallpaper', accountId))) parts.push('image:wallpaper');
  }
  if (!server.audio && differs(readAudioPrefs(), DEFAULT_AUDIO_PREFS)) parts.push('audio');
  return parts;
};

/* Pull */

const pullImage = async (kind, version, accountId) => {
  if ((readVersions(accountId)[kind] ?? null) === version) return;
  if (version === null) {
    await deleteImage(imageId(kind, accountId));
  } else {
    const { data } = await apiClient.get(`/me/images/${kind}`, { responseType: 'blob', timeout: PULL_TIMEOUT_MS });
    await saveImage(imageId(kind, accountId), data);
  }
  writeVersion(accountId, kind, version);
};

// Returns { isAdmin, profile }. `profile` holds the changes to apply to the local one, or null to keep it.
export const pullAccount = async () => {
  const accountId = getActiveAccountId();
  const { data: server } = await apiClient.get('/me', { timeout: PULL_TIMEOUT_MS });
  if (server.isGuest) return { isAdmin: false, profile: null };

  const firstUpload = findFirstUpload(server, accountId);
  if (firstUpload.length > 0) markUnsaved(firstUpload, accountId);
  const unsaved = readUnsaved(accountId);

  if (server.settings && !unsaved.includes('settings')) dbSet(`${SETTINGS_KEY}:${accountId}`, cleanSettings(server.settings));
  if (server.audio && !unsaved.includes('audio')) dbSet(`${AUDIO_KEY}:${accountId}`, server.audio);
  await Promise.all(
    IMAGE_KINDS.filter((kind) => !unsaved.includes(`image:${kind}`)).map((kind) =>
      pullImage(kind, server.images[kind] ?? null, accountId).catch((error) => console.error(`Couldn't load the ${kind}`, error)),
    ),
  );

  if (unsaved.length > 0) schedulePush();
  const useServerProfile = server.profile && !unsaved.includes('profile');
  return { isAdmin: server.isAdmin, profile: useServerProfile ? fromServer(server.profile, accountId) : null };
};

/* Push */

const sendPart = async (part, accountId) => {
  if (part.startsWith('image:')) {
    const kind = part.slice('image:'.length);
    const url = getImageUrl(imageId(kind, accountId));
    if (!url) {
      await apiClient.delete(`/me/images/${kind}`);
      writeVersion(accountId, kind, null);
      return;
    }
    const blob = await (await fetch(url)).blob();
    const { data } = await apiClient.put(`/me/images/${kind}`, blob, { headers: { 'Content-Type': blob.type || 'image/jpeg' } });
    writeVersion(accountId, kind, data.version);
    return;
  }
  const profile = findProfile(accountId);
  const body = {
    profile: () => profile && toServer(profile),
    settings: () => cleanSettings(readStoredSettings()),
    audio: readAudioPrefs,
  }[part]?.();
  if (body) await apiClient.patch('/me', { [part]: body });
};

let timer = null;
let sending = Promise.resolve();

const send = async () => {
  const accountId = getActiveAccountId();
  if (!accountId || getSession()?.isGuest) return;
  for (const part of readUnsaved(accountId)) {
    const revision = getRevision(part);
    try {
      await sendPart(part, accountId);
    } catch (error) {
      // Rejected by the server: sending the same again wouldn't help. Anything else is retried with the next change.
      const status = error.response?.status;
      if (![400, 403, 413].includes(status)) throw error;
      console.error(`The server rejected the change (${part})`, error);
    }
    if (getRevision(part) === revision) markSaved(part, accountId);
  }
};

// Sends what is pending now. Never rejects: whatever fails stays marked as unsaved.
export const pushAccount = () => {
  clearTimeout(timer);
  sending = sending.then(send).catch((error) => console.error("Changes couldn't be saved on the server yet", error));
  return sending;
};

function schedulePush() {
  clearTimeout(timer);
  timer = setTimeout(pushAccount, PUSH_DELAY_MS);
}

onUnsaved(schedulePush);

/* Uploaded photos */

export const saveAccountImage = async (kind, blob) => {
  const accountId = getActiveAccountId();
  await saveImage(imageId(kind, accountId), blob);
  markUnsaved([`image:${kind}`], accountId);
  return imageId(kind, accountId);
};

export const deleteAccountImage = async (kind) => {
  const accountId = getActiveAccountId();
  await deleteImage(imageId(kind, accountId));
  markUnsaved([`image:${kind}`], accountId);
};
