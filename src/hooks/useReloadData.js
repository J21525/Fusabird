import { useIsFetching, useQueryClient } from '@tanstack/react-query';

// Reload action: marks all cached data as stale and refetches what is on screen.
// Everything else is requested the next time it is needed.
export const useReloadData = () => {
  const queryClient = useQueryClient();
  const fetchingCount = useIsFetching();

  const reload = () => {
    queryClient.invalidateQueries();
  };

  // Drop what isn't in use and reload what's visible
  const clearStoredData = () => {
    queryClient.removeQueries({ type: 'inactive' });
    queryClient.invalidateQueries();
  };

  return { reload, clearStoredData, isReloading: fetchingCount > 0 };
};
