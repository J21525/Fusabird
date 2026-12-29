import SettingsProvider from './SettingsProvider.jsx';
import DataProvider from './DataProvider.jsx';
import LibraryProvider from './LibraryProvider.jsx';
import PlayerProvider from './PlayerProvider.jsx';
import PlaybackProvider from './PlaybackProvider.jsx';
import UiProvider from './UiProvider.jsx';
import SharedVideoProvider from './SharedVideoProvider.jsx';
import VideoLibraryProvider from './VideoLibraryProvider.jsx';

// Everything scoped to the signed-in account. AppShell mounts it anew for each account, so switching accounts
// or signing out unmounts it all: audio stops, and the queue and settings are discarded.
function AccountProviders({ children }) {
  return (
    <SettingsProvider>
      <DataProvider>
        <VideoLibraryProvider>
          <LibraryProvider>
            <PlayerProvider>
              <PlaybackProvider>
                <SharedVideoProvider>
                  <UiProvider>{children}</UiProvider>
                </SharedVideoProvider>
              </PlaybackProvider>
            </PlayerProvider>
          </LibraryProvider>
        </VideoLibraryProvider>
      </DataProvider>
    </SettingsProvider>
  );
}

export default AccountProviders;
