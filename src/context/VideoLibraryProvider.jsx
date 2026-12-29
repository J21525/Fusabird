import { useState } from 'react';
import { VideoLibraryContext } from './VideoLibraryContext.js';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { useSettings } from '../hooks/useSettings.js';
import { getVideoIndex } from '../services/musicVideoService.js';
import { findVideo } from '../utils/musicVideoMatching.js';

// Single video catalog query for the whole app: rows, cards and the now-playing screen check here whether a song
// has a video (in-memory lookup, no requests).
// refreshIndex() is called after a video sync so everyone sees the new catalog.
function VideoLibraryProvider({ children }) {
  const [version, setVersion] = useState(0);
  const { data: index } = useRemoteData(getVideoIndex, version);
  const { settings } = useSettings();

  const value = {
    index,
    refreshIndex: () => setVersion((current) => current + 1),
    findVideoFor: (track) => (index && track ? findVideo(index, track, settings.videoMatching) : null),
  };

  return <VideoLibraryContext.Provider value={value}>{children}</VideoLibraryContext.Provider>;
}

export default VideoLibraryProvider;
