import { useRemoteData } from './useRemoteData.js';
import { getArtists } from '../services/musicService.js';
import { getCoverArtUrl } from '../services/subsonicClient.js';

// Photos of artists known only by their id, as in the history. The id of a photo changes with the image, and only the
// list of artists has the current one. Returns (artistId, size) => url
export const useArtistPhoto = () => {
  const { data: artists, isLoading } = useRemoteData(getArtists, null);
  const covers = new Map((artists ?? []).map((artist) => [artist.id, artist.coverArt]));
  return (id, size) => (id && !isLoading ? getCoverArtUrl(covers.get(id) ?? `ar-${id}`, size) : '');
};
