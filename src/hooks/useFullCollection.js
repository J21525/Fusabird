import { useEffect, useMemo } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { getFunctionId } from '../utils/functionId.js';

// Downloads a full collection in batches (e.g. 500 tracks per request).
// The first batch renders right away and the rest arrive in the background, so client-side filtering and
// sorting cover everything loaded so far.
// fetchPage(offset, size) must be a stable function (defined outside the component).
export const useFullCollection = (fetchPage, pageSize = 500) => {
  const query = useInfiniteQuery({
    queryKey: [getFunctionId(fetchPage), 'collection'],
    queryFn: ({ pageParam }) => fetchPage(pageParam, pageSize),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === pageSize ? allPages.length * pageSize : undefined,
  });

  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;

  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !isFetchNextPageError) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);

  const items = useMemo(() => query.data?.pages.flat() ?? [], [query.data]);

  return {
    items,
    isLoading: query.isPending,
    isLoadingMore: Boolean(hasNextPage),
    error: query.error ?? null,
  };
};
