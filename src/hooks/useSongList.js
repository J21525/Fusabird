import { usePlayer } from './usePlayer.js';
import { useFavorites } from './useFavorites.js';
import { mapSongToTrack } from '../utils/mappers.js';

// Everything a page needs to show song lists with playback and favorites.
export const useSongList = () => {
  const { playQueue, currentTrack } = usePlayer();
  const { isFavorite, toggleFavorite } = useFavorites();

  const toTracks = (songs) => songs.map(mapSongToTrack);

  // Props for <TrackList {...listPropsFor(songs)} />
  const listPropsFor = (songs) => ({
    currentTrackId: currentTrack?.id,
    isFavorite,
    onToggleFavorite: toggleFavorite,
    // orderedSongs: the songs as displayed (filtered and sorted)
    onPlaySong: (index, orderedSongs) => playQueue(toTracks(orderedSongs ?? songs), index),
  });

  const playAll = (songs) => playQueue(toTracks(songs));

  return { toTracks, listPropsFor, playAll };
};
