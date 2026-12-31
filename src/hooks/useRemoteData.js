import { useQuery } from '@tanstack/react-query';
import { getFunctionId } from '../utils/functionId.js';

// Fetches a value from a single parameter and caches it.
// - A new parameter fetches new data (or reuses the cached result).
// - For requests without a parameter, pass null as the second argument.
// - options: more of useQuery, such as staleTime.
// fetchData must be a stable function (defined outside the component): its identity is part of the cache key.
export const useRemoteData = (fetchData, argument, options) => {
  const query = useQuery({
    queryKey: [getFunctionId(fetchData), argument ?? null],
    queryFn: async () => (await fetchData(argument)) ?? null,
    ...options,
  });

  return {
    data: query.data ?? null,
    error: query.error ?? null,
    isLoading: query.isPending,
    isFetching: query.isFetching,
  };
};
