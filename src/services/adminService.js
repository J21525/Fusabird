import { apiClient } from './apiClient.js';
import { localized, t } from '../i18n/index.js';

// Everything here requires an administrator; the server checks it on every request.

const MAINTENANCE_TIMEOUT_MS = 180_000; // a large database takes a while to optimize

const MESSAGES = localized(() => ({
  invalid_username: t('Enter a username of up to 64 characters.'),
  invalid_password: t('The password needs between 8 and 256 characters.'),
  username_taken: t('That username is already taken.'),
  user_not_found: t('That user no longer exists.'),
  own_account: t("You can't delete your own account or change its role."),
  last_admin: t('There must be at least one administrator.'),
  video_not_found: t('That video is no longer in the library.'),
  invalid_video: t("The server didn't accept the video data."),
  invalid_song: t('That song is no longer in the library.'),
  invalid_image: t("The server didn't accept the image."),
  artist_not_found: t('That artist is no longer in the library.'),
  invalid_artist: t("The server didn't accept the information. Check the address of the biography and the MusicBrainz ID."),
  invalid_link: t('Every link needs a name and an address that starts with https://.'),
  invalid_alias: t('Those other names can\'t be used. They must be different from the name of the artist, and 20 at most.'),
  gallery_full: t('The gallery is full: it has room for 40 uploaded photos.'),
  invalid_language: t("The server didn't accept that value."),
  invalid_performance: t("The server didn't accept that value."),
  invalid_limit: t("The server didn't accept that value."),
  scan_running: t('The library is being scanned. Try again when it finishes.'),
  guest_account: t('The guest account has no data of its own.'),
  invalid_profile: t("The server didn't accept the profile of the backup."),
  too_large: t('The backup is too large for the server.'),
  not_admin: t("Your account isn't an administrator anymore."),
}));

const call = async (method, path, data, params, timeout, responseType) => {
  try {
    return (await apiClient.request({ method, url: `/admin/${path}`, data, params, timeout, responseType })).data;
  } catch (error) {
    const known = MESSAGES[error.response?.data?.error];
    throw new Error(known ?? (error.response ? t('The server had a problem. Try again.') : t("Couldn't connect to the server.")), { cause: error });
  }
};

const userPath = (id) => `users/${encodeURIComponent(id)}`;

// Language of the sign-in screen, or null for the one of the browser
export const getSignInOptions = () => call('get', 'sign-in');
export const updateSignInOptions = (changes) => call('patch', 'sign-in', changes);

export const getUsers = () => call('get', 'users');
export const createUser = ({ username, password, isAdmin }) => call('post', 'users', { username, password, isAdmin });
export const updateUser = (id, changes) => call('patch', userPath(id), changes);
export const deleteUser = (id) => call('delete', userPath(id));
// The data of an account, for its backup (see accountBackup.js)
export const getUserProfile = (id) => call('get', `${userPath(id)}/profile`);
export const updateUserProfile = (id, changes) => call('patch', `${userPath(id)}/profile`, changes);
export const getUserHistory = (id) => call('get', `${userPath(id)}/history`, undefined, undefined, MAINTENANCE_TIMEOUT_MS);
export const addUserHistory = (id, entries) => call('post', `${userPath(id)}/history`, entries, undefined, MAINTENANCE_TIMEOUT_MS);
export const getUserImage = (id, kind) => call('get', `${userPath(id)}/images/${kind}`, undefined, undefined, undefined, 'blob');
export const saveUserImage = (id, kind, blob) => call('put', `${userPath(id)}/images/${kind}`, blob);
export const getLibraryStatus = () => call('get', 'library');
export const getLibraryTotals = () => call('get', 'library/totals');
export const startScan = () => call('post', 'scan');
export const getServerInfo = () => call('get', 'about');
export const getPerformance = () => call('get', 'performance');
export const updatePerformance = (changes) => call('patch', 'performance', changes);
// { songs, playlists }, null without a limit
export const getPlaylistLimits = () => call('get', 'playlists');
export const updatePlaylistLimits = (changes) => call('patch', 'playlists', changes);
// { lookup }: whether the information of the artists can be looked for on the Internet
export const getArtistOptions = () => call('get', 'artists');
export const updateArtistOptions = (changes) => call('patch', 'artists', changes);
const artistPath = (id) => `artists/${encodeURIComponent(id)}`;
// changes: { bio, bioSource, bioCredit, links, musicBrainzId, aliases }
export const updateArtist = (id, changes) => call('patch', artistPath(id), changes);
// kind: 'photo', 'banner', 'logo' (one of each) or 'gallery'
export const saveArtistImage = (id, kind, blob, credit = '') => call('put', `${artistPath(id)}/images/${kind}`, blob, { credit });
export const deleteArtistImage = (imageId) => call('delete', `artist-images/${imageId}`);
export const runMaintenance = (action) => call('post', `performance/${action}`, undefined, undefined, MAINTENANCE_TIMEOUT_MS);

// { matching } for the whole library, and items: [{ path, adjust?, probe?, sync?, manual?, loop?, song?, limits? }]
export const updateVideos = (changes) => call('patch', 'videos', changes);
// Codec, size, bit rate and problems of every video, as found by the last scan
export const getVideoHealth = async () => (await call('get', 'videos/health')).videos;
export const saveVideoThumbnail = (path, blob) => call('put', 'videos/thumbnail', blob, { path });
