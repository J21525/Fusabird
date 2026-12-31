import { useSyncExternalStore } from 'react';
import { getAlbumDetails, getArtistPage, getArtists, getStarredSongs, setAlbumStarred, setArtistStarred, starSong, unstarSong } from '../services/musicService';
import { queryClient } from '../services/queryClient.js';
import { getFunctionId } from '../utils/functionId.js';
import { dismissNotice, showNotice } from '../utils/notices.js';
import { burst } from '../utils/particles.js';

// Favorite changes go to a shared store: marking a song in the player updates its heart in every list.
let overrides = {};
const listeners = new Set();

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const getSnapshot = () => overrides;

const setOverride = (songId, value) => {
  overrides = { ...overrides, [songId]: value };
  listeners.forEach((listener) => listener());
};

const saveFavorite = async (song, value) => {
  setOverride(song.id, value);
  try {
    if (value) await starSong(song.id);
    else await unstarSong(song.id);
    // The favorites page and the sections that use it must refetch
    queryClient.invalidateQueries({ queryKey: [getFunctionId(getStarredSongs)] });
    queryClient.invalidateQueries({ queryKey: ['library', 'starred-songs'] });
  } catch (error) {
    console.error('Could not update favorite', error);
    setOverride(song.id, !value);
    showNotice(`“${song.title}” couldn't be ${value ? 'added to' : 'removed from'} your favorites. Check the connection and try again.`);
  }
};

const albumKey = (album) => `album:${album.id}`;

const saveAlbumFavorite = async (album, value) => {
  setOverride(albumKey(album), value);
  try {
    await setAlbumStarred(album.id, value);
    queryClient.invalidateQueries({ queryKey: [getFunctionId(getAlbumDetails), album.id] });
  } catch (error) {
    console.error('Could not update favorite', error);
    setOverride(albumKey(album), !value);
    showNotice(`“${album.name}” couldn't be ${value ? 'added to' : 'removed from'} your favorites. Check the connection and try again.`);
  }
};

const artistKey = (artist) => `artist:${artist.id}`;

const saveArtistFavorite = async (artist, value) => {
  setOverride(artistKey(artist), value);
  try {
    await setArtistStarred(artist.id, value);
    queryClient.invalidateQueries({ queryKey: [getFunctionId(getArtists)] });
    queryClient.invalidateQueries({ queryKey: [getFunctionId(getArtistPage), artist.id] });
  } catch (error) {
    console.error('Could not update favorite', error);
    setOverride(artistKey(artist), !value);
    showNotice(`“${artist.name}” couldn't be ${value ? 'added to' : 'removed from'} your favorites. Check the connection and try again.`);
  }
};

export const useFavorites = () => {
  const current = useSyncExternalStore(subscribe, getSnapshot);

  const isFavorite = (song) => current[song.id] ?? Boolean(song.starred);

  // button: where the particles come out
  const toggle = (isOn, name, save, button) => {
    burst(button, isOn ? 'unfavorite' : 'favorite');
    if (isOn) showNotice(`“${name}” is no longer a favorite.`, { scope: 'favorites', onUndo: () => save(true) });
    else dismissNotice('favorites');
    return save(!isOn);
  };

  const toggleFavorite = (song, button) => toggle(isFavorite(song), song.title, (value) => saveFavorite(song, value), button);

  const isAlbumFavorite = (album) => current[albumKey(album)] ?? Boolean(album.starred);
  const toggleAlbumFavorite = (album, button) =>
    toggle(isAlbumFavorite(album), album.name, (value) => saveAlbumFavorite(album, value), button);

  const isArtistFavorite = (artist) => current[artistKey(artist)] ?? Boolean(artist.starred);
  const toggleArtistFavorite = (artist, button) =>
    toggle(isArtistFavorite(artist), artist.name, (value) => saveArtistFavorite(artist, value), button);

  return { isFavorite, toggleFavorite, isAlbumFavorite, toggleAlbumFavorite, isArtistFavorite, toggleArtistFavorite };
};
