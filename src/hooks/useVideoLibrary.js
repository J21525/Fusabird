import { useContext } from 'react';
import { VideoLibraryContext } from '../context/VideoLibraryContext.js';

export const useVideoLibrary = () => useContext(VideoLibraryContext);

// Video for a song, or null. Accepts Navidrome songs or player tracks.
export const useVideoFor = (track) => useContext(VideoLibraryContext).findVideoFor(track);
