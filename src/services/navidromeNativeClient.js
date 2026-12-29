import axios from 'axios';
import { getSession, invalidateSession, refreshToken } from './authStore.js';

const NATIVE_BASE_URL = '/navidrome';

export const nativeClient = axios.create({ baseURL: NATIVE_BASE_URL, timeout: 20000 });

// The JWT comes from the signed-in session
nativeClient.interceptors.request.use((config) => {
  const session = getSession();
  if (!session) return Promise.reject(new axios.CanceledError('No active session'));
  config.headers['X-ND-Authorization'] = `Bearer ${session.token}`;
  return config;
});

nativeClient.interceptors.response.use(
  (response) => {
    // Navidrome returns a renewed token in this header when the current one is about to expire
    const renewed = response.headers?.['x-nd-authorization'];
    if (typeof renewed === 'string' && renewed.startsWith('Bearer ')) refreshToken(renewed.slice(7));
    return response;
  },
  (error) => {
    if (error.response?.status === 401) invalidateSession();
    throw error;
  },
);
