import { apiClient } from './apiClient.js';
import { localized, t } from '../i18n/index.js';

// The server decides who can do what (server/src/playlists.rs). What is hidden here is a courtesy.
const MESSAGES = localized(() => ({
  not_allowed: t("Your account can't do that. An administrator can allow it."),
  not_owner: t('Only the owner can change that.'),
  not_your_song: t('You can only remove the songs you added.'),
  smart_playlist: t('The songs of a smart playlist come from its rules.'),
  invalid_rules: t("The server didn't accept the rules."),
  too_many_songs: t('That goes over the limit of songs per playlist of this server.'),
  too_many_playlists: t('You reached the limit of playlists of this server.'),
  playlist_not_found: t("That playlist doesn't exist anymore, or it is no longer shared with you."),
  playlist_changed: t('Somebody changed the playlist meanwhile. Check it and try again.'),
  invalid_name: t('Enter a name of up to 200 characters.'),
  invalid_comment: t('The description can have up to 1000 characters.'),
  invalid_image: t("The server didn't accept the image."),
}));

const call = async (method, path = '', data, params) => {
  try {
    return (await apiClient.request({ method, url: `/playlists${path}`, data, params })).data;
  } catch (error) {
    const known = MESSAGES[error.response?.data?.error];
    throw new Error(known ?? (error.response ? t('The server had a problem. Try again.') : t("Couldn't connect to the server.")), { cause: error });
  }
};

const pathOf = (id) => `/${encodeURIComponent(id)}`;

// [{ id, name, owner, songCount, coverArt, isOwner, canAdd, visibility: 'private' | 'shared' | 'public', ... }]
export const getPlaylists = () => call('get');
// Also entry (its songs, with addedBy, addedAt and canRemove) and, for the owner, members: [{ id, canAdd }]
export const getPlaylistDetails = (id) => call('get', pathOf(id));
export const getPlaylistTracks = async (id) => (await getPlaylistDetails(id)).entry;
// { permissions, limits: { songs, playlists }, people: [{ id, username, alias }], decades }
export const getPlaylistOptions = () => call('get', '/options');

// smart: the rules of a smart playlist (config/smartRules.js), instead of songs
export const createPlaylist = (name, songs = [], smart = undefined) => call('post', '', { name, songs, smart });
// { songs (the first ones), count, duration }
export const previewSmartPlaylist = (smart) => call('post', '/preview', smart);
export const getPlaylistSuggestions = async (id) => (await call('get', `${pathOf(id)}/suggestions`)).songs;
export const updatePlaylist = (id, changes) => call('patch', pathOf(id), changes);
export const savePlaylistCover = (id, blob) => call('put', `${pathOf(id)}/cover`, blob);
export const deletePlaylist = (id) => call('delete', pathOf(id));

// duplicates: 'add', 'skip' or 'ask', which adds nothing and says how many there are. Returns { added, duplicates }
export const addSongsToPlaylist = (id, songs, duplicates = 'add') => call('post', `${pathOf(id)}/songs`, { songs, duplicates });
export const insertSongInPlaylist = (id, song, at) => call('post', `${pathOf(id)}/songs`, { songs: [song], at });
export const removeSongFromPlaylist = (id, index, song) => call('delete', `${pathOf(id)}/songs/${index}`, undefined, { song });
export const savePlaylistOrder = (id, songs) => call('put', `${pathOf(id)}/songs`, { songs });

// filters: { text, genre, decade, favorites, new }. Returns { songs, hasMore }
export const findSongsToAdd = (id, filters, offset) => call('get', `${pathOf(id)}/candidates`, undefined, { ...filters, offset });
