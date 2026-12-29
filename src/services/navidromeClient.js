import axios from 'axios';
import { getSession, invalidateSession } from './authStore.js';

const API_PATH = '/navidrome/rest';
const API_VERSION = '1.16.1';
const CLIENT_NAME = 'my-music-web';

// Subsonic error codes that mean "invalid credentials"
const SUBSONIC_AUTH_ERRORS = [40, 41, 44];

// Token authentication parameters (u + t + s). The password is never sent or stored:
// "t" and "s" were issued by Navidrome at sign-in.
const buildAuthParams = (session) => ({
  u: session.username,
  t: session.subsonicToken,
  s: session.subsonicSalt,
  v: API_VERSION,
  c: CLIENT_NAME,
  f: 'json',
});

export const navidromeClient = axios.create({ baseURL: API_PATH, timeout: 20000 });

// Added to every request, reading the session at call time
navidromeClient.interceptors.request.use((config) => {
  const session = getSession();
  if (!session) return Promise.reject(new axios.CanceledError('No active session'));
  config.params = { ...buildAuthParams(session), ...config.params };
  return config;
});

// Subsonic answers 200 even on errors, so the envelope is inspected to detect invalid sessions
navidromeClient.interceptors.response.use(
  (response) => {
    const errorCode = response.data?.['subsonic-response']?.error?.code;
    if (SUBSONIC_AUTH_ERRORS.includes(errorCode)) invalidateSession();
    return response;
  },
  (error) => {
    if (error.response?.status === 401) invalidateSession();
    throw error;
  },
);

// Covers and audio are loaded by <img>/<audio>, which need the full URL
const buildUrl = (endpoint, extraParams) => {
  const session = getSession();
  if (!session) return '';
  const query = new URLSearchParams({ ...buildAuthParams(session), ...extraParams });
  return `${API_PATH}/${endpoint}?${query}`;
};

export const getCoverArtUrl = (coverArtId, size = 300) =>
  coverArtId ? buildUrl('getCoverArt', { id: coverArtId, size }) : '';

// Without a transcoding rule the original file is requested ("raw"): the server supports range requests, so the
// browser downloads in chunks and can seek anywhere.
// With a rule (see config/transcodingOptions.js) Navidrome converts the audio to the requested format and quality;
// estimateContentLength keeps duration and seeking available even though the file is generated on the fly.
export const getStreamUrl = (songId, transcodeRule = null) =>
  buildUrl(
    'stream',
    transcodeRule
      ? { id: songId, format: transcodeRule.format, maxBitRate: transcodeRule.maxBitRate, estimateContentLength: true }
      : { id: songId, format: 'raw' },
  );
