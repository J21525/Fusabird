import { apiClient } from './apiClient.js';

// What administrators wrote about an artist, and its images:
// { bio, bioSource, bioCredit, links: [{ label, url }], musicBrainzId, aliases, photo, banner, logo, gallery }
// An image is { id, cover, credit }: cover is for getCoverArtUrl(), and id is null if it comes from the music folder.
export const getArtistProfile = async (artistId) => (await apiClient.get(`/artists/${encodeURIComponent(artistId)}`)).data;
