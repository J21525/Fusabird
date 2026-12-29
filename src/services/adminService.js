import { apiClient } from './apiClient.js';

// Everything here requires an administrator; the server checks it on every request.

const MESSAGES = {
  invalid_username: 'Enter a username of up to 64 characters.',
  invalid_password: 'The password needs between 8 and 256 characters.',
  username_taken: 'That username is already taken.',
  user_not_found: 'That user no longer exists.',
  own_account: "You can't delete your own account or change its role.",
  last_admin: 'There must be at least one administrator.',
  video_not_found: 'That video is no longer in the library.',
  invalid_video: "The server didn't accept the video data.",
  invalid_image: "The server didn't accept the thumbnail.",
  not_admin: "Your account isn't an administrator anymore.",
};

const call = async (method, path, data, params) => {
  try {
    return (await apiClient.request({ method, url: `/admin/${path}`, data, params })).data;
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
export const startScan = () => call('post', 'scan');

// { matching } for the whole library, and items: [{ path, adjust?, probe?, sync? }]
export const updateVideos = (changes) => call('patch', 'videos', changes);
export const saveVideoThumbnail = (path, blob) => call('put', 'videos/thumbnail', blob, { path });
