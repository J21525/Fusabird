import { useSyncExternalStore } from 'react';
import { starSong, unstarSong, getStarredSongs } from '../services/musicService';
import { queryClient } from '../services/queryClient.js';
import { getFunctionId } from '../utils/functionId.js';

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

export const useFavorites = () => {
  const current = useSyncExternalStore(subscribe, getSnapshot);

  const isFavorite = (song) => current[song.id] ?? Boolean(song.starred);

  const toggleFavorite = async (song) => {
    const nextValue = !isFavorite(song);
    setOverride(song.id, nextValue);
    try {
      if (nextValue) await starSong(song.id);
      else await unstarSong(song.id);
      // The favorites page and the sections that use it must refetch
      queryClient.invalidateQueries({ queryKey: [getFunctionId(getStarredSongs)] });
      queryClient.invalidateQueries({ queryKey: ['library', 'starred-songs'] });
    } catch (error) {
      console.error('Could not update favorite', error);
      setOverride(song.id, !nextValue);
    }
  };

  return { isFavorite, toggleFavorite };
};
