import { useSyncExternalStore } from 'react';
import { starSong, unstarSong, getStarredSongs } from '../services/musicService';
import { queryClient } from '../services/queryClient.js';
import { getFunctionId } from '../utils/functionId.js';
import { dismissNotice, showNotice } from '../utils/notices.js';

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

export const useFavorites = () => {
  const current = useSyncExternalStore(subscribe, getSnapshot);

  const isFavorite = (song) => current[song.id] ?? Boolean(song.starred);

  const toggleFavorite = (song) => {
    const nextValue = !isFavorite(song);
    if (nextValue) dismissNotice('favorites');
    else {
      showNotice(`“${song.title}” is no longer a favorite.`, { scope: 'favorites', onUndo: () => saveFavorite(song, true) });
    }
    return saveFavorite(song, nextValue);
  };

  return { isFavorite, toggleFavorite };
};
