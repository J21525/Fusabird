import axios from 'axios';
import { getSession, invalidateSession } from './authStore.js';

export const apiClient = axios.create({ baseURL: '/api', timeout: 20000 });

// The token comes from the signed-in session
apiClient.interceptors.request.use((config) => {
  const session = getSession();
  if (!session) return Promise.reject(new axios.CanceledError('No active session'));
  config.headers['Authorization'] = `Bearer ${session.token}`;
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) invalidateSession();
    throw error;
  },
);
