import { MUSIC_VIDEOS_URL } from '../config/musicVideos.js';
import { apiClient } from './apiClient.js';
import { queryClient } from './queryClient.js';

// Video catalog. The server keeps everything about each video in its database: the songs it belongs to, delay, speed,
// loop, duration and thumbnail. Browsers only look it up.

const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');
const fileUrl = (path) => `${MUSIC_VIDEOS_URL}/${encodePath(path)}`;

const versionUrl = (path, version) => fileUrl(path.replace(/\.mp4$/i, `.${version}.mp4`));

const toEntry = ({ path, hasMedium, hasLite, thumbnail, ...details }) => ({
  ...details,
  key: path,
  fileName: path.split('/').at(-1),
  url: fileUrl(path),
  mediumUrl: hasMedium ? versionUrl(path, 'medium') : undefined,
  liteUrl: hasLite ? versionUrl(path, 'lite') : undefined,
  // The version makes browsers fetch the image again when it changes
  thumbnail: thumbnail ? `${MUSIC_VIDEOS_URL}/.thumbnails/${encodePath(path)}?v=${thumbnail}` : null,
});

const loadIndex = async () => {
  const { data } = await apiClient.get('/videos');
  const entries = data.videos.map(toEntry);
  const bySong = new Map(entries.flatMap((entry) => entry.songs.map((songId) => [songId, entry])));
  return { entries, bySong, size: entries.length, matching: data.matching };
};

// One query for the whole app. It is refetched by "Reload data", like the rest of the library.
export const VIDEO_INDEX_QUERY = { queryKey: ['videos'], queryFn: loadIndex, staleTime: Infinity, gcTime: Infinity };

// Null if the catalog can't be loaded: the app works the same without videos
export const getVideoIndex = () => queryClient.fetchQuery(VIDEO_INDEX_QUERY).catch(() => null);

export const refreshVideoIndex = () => queryClient.fetchQuery({ ...VIDEO_INDEX_QUERY, staleTime: 0 });
