import { MUSIC_VIDEOS_URL } from '../config/musicVideos.js';
import { buildVideoIndex, parseVideoPath } from '../utils/musicVideoMatching.js';
import { apiClient } from './apiClient.js';
import { queryClient } from './queryClient.js';

// Video catalog. The server finds the videos when it scans the library, and keeps with each one what administrators
// have prepared: automatic sync, manual adjustment, duration and thumbnail.

const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');
const fileUrl = (path) => `${MUSIC_VIDEOS_URL}/${encodePath(path)}`;

const toEntry = ({ path, size, mtime, hasLite, thumbnail, ...details }) => ({
  ...parseVideoPath(path.split('/'), { mtime, size }),
  ...details,
  url: fileUrl(path),
  liteUrl: hasLite ? fileUrl(path.replace(/\.mp4$/i, '.lite.mp4')) : undefined,
  // The version makes browsers fetch the image again when it changes
  thumbnail: thumbnail ? `${MUSIC_VIDEOS_URL}/.thumbnails/${encodePath(path)}?v=${thumbnail}` : null,
});

const loadIndex = async () => {
  const { data } = await apiClient.get('/videos');
  return { ...buildVideoIndex(data.videos.map(toEntry)), matching: data.matching };
};

// One query for the whole app. It is refetched by "Reload data", like the rest of the library.
export const VIDEO_INDEX_QUERY = { queryKey: ['videos'], queryFn: loadIndex, staleTime: Infinity, gcTime: Infinity };

// Null if the catalog can't be loaded: the app works the same without videos
export const getVideoIndex = () => queryClient.fetchQuery(VIDEO_INDEX_QUERY).catch(() => null);

export const refreshVideoIndex = () => queryClient.fetchQuery({ ...VIDEO_INDEX_QUERY, staleTime: 0 });
