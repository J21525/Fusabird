import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { VideoLibraryContext } from './VideoLibraryContext.js';
import { useAuth } from '../hooks/useAuth.js';
import { VIDEO_INDEX_QUERY } from '../services/musicVideoService.js';
import { migrateLocalVideoData } from '../services/videoMigration.js';
import { findVideo } from '../utils/musicVideoMatching.js';

// Rows, cards and the now-playing screen check here whether a song has a video (in-memory lookup, no requests)
function VideoLibraryProvider({ children }) {
  const { isServerAdmin } = useAuth();
  const { data: index = null } = useQuery(VIDEO_INDEX_QUERY);

  useEffect(() => {
    if (isServerAdmin) migrateLocalVideoData();
  }, [isServerAdmin]);

  const value = {
    index,
    findVideoFor: (track) => (index && track ? findVideo(index, track, index.matching) : null),
  };

  return <VideoLibraryContext.Provider value={value}>{children}</VideoLibraryContext.Provider>;
}

export default VideoLibraryProvider;
