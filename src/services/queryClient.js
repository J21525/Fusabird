import { QueryClient } from '@tanstack/react-query';
import { readStoredSettings } from '../utils/settingsStorage.js';

// With cached data on, responses are reused until the user reloads. With it off, every screen refetches its data.
export const buildQueryDefaults = (useCache) => ({
  queries: {
    staleTime: useCache ? Infinity : 0,
    gcTime: useCache ? Infinity : 0,
    refetchOnWindowFocus: false,
    retry: 1,
  },
});

export const queryClient = new QueryClient({
  defaultOptions: buildQueryDefaults(readStoredSettings().useCache),
});
