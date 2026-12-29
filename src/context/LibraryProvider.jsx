import { useState } from 'react';
import { LibraryContext } from './LibraryContext.js';

// Version counter for playlists. Creating or deleting one bumps it, and everything that depends on it refetches.
function LibraryProvider({ children }) {
  const [playlistsVersion, setPlaylistsVersion] = useState(0);

  const notifyPlaylistsChanged = () => setPlaylistsVersion((version) => version + 1);

  return (
    <LibraryContext.Provider value={{ playlistsVersion, notifyPlaylistsChanged }}>
      {children}
    </LibraryContext.Provider>
  );
}

export default LibraryProvider;
