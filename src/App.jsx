import { lazy, Suspense, useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import Sidebar from './Components/Organisms/Sidebar.jsx';
import Navbar from './Components/Organisms/Navbar.jsx';
import PlayerBar from './Components/Organisms/PlayerBar.jsx';
import SidePanel from './Components/Organisms/SidePanel.jsx';
import HomePage from './pages/HomePage.jsx';
import { useShortcuts } from './hooks/useShortcuts.js';
import { useMediaQuery } from './hooks/useMediaQuery.js';
import StatsSkeleton from './Components/Molecules/StatsSkeleton.jsx';
import NoticeBar from './Components/Molecules/NoticeBar.jsx';
import './layout.css';
import './swipe.css';
import './pages/pages.css';

// Route-level code splitting: heavy screens are only fetched when first visited.
const AdminPage = lazy(() => import('./pages/AdminPage.jsx'));
const AlbumPage = lazy(() => import('./pages/AlbumPage.jsx'));
const AlbumsPage = lazy(() => import('./pages/AlbumsPage.jsx'));
const ArtistPage = lazy(() => import('./pages/ArtistPage.jsx'));
const ArtistsPage = lazy(() => import('./pages/ArtistsPage.jsx'));
const FavoritesPage = lazy(() => import('./pages/FavoritesPage.jsx'));
const GenrePage = lazy(() => import('./pages/GenrePage.jsx'));
const GenresPage = lazy(() => import('./pages/GenresPage.jsx'));
const PlaylistPage = lazy(() => import('./pages/PlaylistPage.jsx'));
const PlaylistsPage = lazy(() => import('./pages/PlaylistsPage.jsx'));
const SearchPage = lazy(() => import('./pages/SearchPage.jsx'));
const StatsPage = lazy(() => import('./pages/StatsPage.jsx'));
const LibraryPage = lazy(() => import('./pages/LibraryPage.jsx'));
const TracksPage = lazy(() => import('./pages/TracksPage.jsx'));
const NowPlayingScreen = lazy(() => import('./Components/Organisms/NowPlayingScreen.jsx'));
const SettingsDialog = lazy(() => import('./Components/Organisms/SettingsDialog.jsx'));
const MiniVideo = lazy(() => import('./Components/Organisms/MiniVideo.jsx'));

// App grid (see layout.css): sidebar | content | side panel, with the player bar as a permanent footer.
// The now-playing screen only covers the top row.
function App() {
  useShortcuts();
  // The sidebar starts open on large screens and hidden on small ones.
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [isSidebarOpen, setIsSidebarOpen] = useState(isDesktop);
  const [wasDesktop, setWasDesktop] = useState(isDesktop);
  if (wasDesktop !== isDesktop) {
    // Reset when crossing the breakpoint (e.g. rotating a tablet).
    setWasDesktop(isDesktop);
    setIsSidebarOpen(isDesktop);
  }

  const toggleSidebar = () => setIsSidebarOpen((open) => !open);
  // On small screens the drawer closes once a destination is picked.
  const handleNavigate = () => {
    if (!isDesktop) setIsSidebarOpen(false);
  };

  return (
    <div className={`layout-app ${isSidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
      <Sidebar isOpen={isSidebarOpen} onToggleSidebar={toggleSidebar} onNavigate={handleNavigate} />
      <div className="sidebar-backdrop" onClick={toggleSidebar} aria-hidden="true" />

      <div className="content-area">
        <Navbar isSidebarOpen={isSidebarOpen} onToggleSidebar={toggleSidebar} />

        <main className="main-content">
          <Suspense fallback={<StatsSkeleton />}>
            <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/favorites" element={<FavoritesPage />} />
            <Route path="/albums" element={<AlbumsPage />} />
            <Route path="/album/:albumId" element={<AlbumPage />} />
            <Route path="/tracks" element={<TracksPage />} />
            <Route path="/artists" element={<ArtistsPage />} />
            <Route path="/artist/:artistId" element={<ArtistPage />} />
            <Route path="/genres" element={<GenresPage />} />
            <Route path="/genre/:genreName" element={<GenrePage />} />
            <Route path="/playlists" element={<PlaylistsPage />} />
            <Route path="/playlist/:playlistId" element={<PlaylistPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/stats" element={<StatsPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/admin" element={<AdminPage />} />
            </Routes>
          </Suspense>
        </main>
      </div>

      <SidePanel />
      <Suspense fallback={null}>
        <NowPlayingScreen />
        <MiniVideo />
      </Suspense>
      <NoticeBar />
      <PlayerBar />
      <Suspense fallback={null}>
        <SettingsDialog />
      </Suspense>
    </div>
  );
}

export default App;
