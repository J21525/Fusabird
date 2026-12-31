import { apiClient } from './apiClient.js';

// Everything here requires an administrator; the server checks it on every request.

const MAINTENANCE_TIMEOUT_MS = 180_000; // a large database takes a while to optimize

const MESSAGES = {
  invalid_username: 'Enter a username of up to 64 characters.',
  invalid_password: 'The password needs between 8 and 256 characters.',
  username_taken: 'That username is already taken.',
  user_not_found: 'That user no longer exists.',
  own_account: "You can't delete your own account or change its role.",
  last_admin: 'There must be at least one administrator.',
  video_not_found: 'That video is no longer in the library.',
  invalid_video: "The server didn't accept the video data.",
  invalid_song: 'That song is no longer in the library.',
  invalid_image: "The server didn't accept the thumbnail.",
  invalid_performance: "The server didn't accept that value.",
  scan_running: 'The library is being scanned. Try again when it finishes.',
  not_admin: "Your account isn't an administrator anymore.",
};

const call = async (method, path, data, params, timeout) => {
  try {
    return (await apiClient.request({ method, url: `/admin/${path}`, data, params, timeout })).data;
  } catch (error) {
    const known = MESSAGES[error.response?.data?.error];
    throw new Error(known ?? (error.response ? 'The server had a problem. Try again.' : "Couldn't connect to the server."), { cause: error });
  }
};

const userPath = (id) => `users/${encodeURIComponent(id)}`;

export const getUsers = () => call('get', 'users');
export const createUser = ({ username, password, isAdmin }) => call('post', 'users', { username, password, isAdmin });
export const updateUser = (id, changes) => call('patch', userPath(id), changes);
export const deleteUser = (id) => call('delete', userPath(id));
export const getLibraryStatus = () => call('get', 'library');
export const getLibraryTotals = () => call('get', 'library/totals');
export const startScan = () => call('post', 'scan');
export const getServerInfo = () => call('get', 'about');
export const getPerformance = () => call('get', 'performance');
export const updatePerformance = (changes) => call('patch', 'performance', changes);
export const runMaintenance = (action) => call('post', `performance/${action}`, undefined, undefined, MAINTENANCE_TIMEOUT_MS);

// { matching } for the whole library, and items: [{ path, adjust?, probe?, sync?, manual?, loop?, song?, limits? }]
export const updateVideos = (changes) => call('patch', 'videos', changes);
// Codec, size, bit rate and problems of every video, as found by the last scan
export const getVideoHealth = async () => (await call('get', 'videos/health')).videos;
export const saveVideoThumbnail = (path, blob) => call('put', 'videos/thumbnail', blob, { path });
