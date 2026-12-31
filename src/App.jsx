import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Sidebar from './Components/Organisms/Sidebar.jsx';
import Navbar from './Components/Organisms/Navbar.jsx';
import PlayerBar from './Components/Organisms/PlayerBar.jsx';
import SidePanel from './Components/Organisms/SidePanel.jsx';
import HomePage from './pages/HomePage.jsx';
import { useShortcuts } from './hooks/useShortcuts.js';
import { usePageFocus } from './hooks/usePageFocus.js';
import { usePlayer } from './hooks/usePlayer.js';
import { useUi } from './hooks/useUi.js';
import { useMediaQuery } from './hooks/useMediaQuery.js';
import StatsSkeleton from './Components/Molecules/StatsSkeleton.jsx';
import NoticeBar from './Components/Molecules/NoticeBar.jsx';
import { t } from './i18n/index.js';
import './layout.css';
import './swipe.css';
import './pages/pages.css';
import './touch.css';

// Route-level code splitting: heavy screens are only fetched when first visited.
const ActivityPage = lazy(() => import('./pages/ActivityPage.jsx'));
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
const TracksPage = lazy(() => import('./pages/TracksPage.jsx'));
const WrappedPage = lazy(() => import('./pages/WrappedPage.jsx'));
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

  const mainRef = useRef(null);
  usePageFocus(mainRef);
  // What the now-playing screen covers can't be reached with the keyboard
  const { isNowPlayingOpen, sidePanel } = useUi();
  const { currentTrack } = usePlayer();
  const isCovered = isNowPlayingOpen && Boolean(currentTrack);
  // On small screens the side panel is over the page
  const isPanelOver = !isDesktop && Boolean(sidePanel && currentTrack);

  // The player bar is in front of the menu: what it opens closes the menu
  if (!isDesktop && isSidebarOpen && (isCovered || isPanelOver)) setIsSidebarOpen(false);

  // The button that was pressed disappears with the menu, so the focus goes to the one that replaces it
  const wasToggledRef = useRef(false);
  const toggleSidebar = () => {
    wasToggledRef.current = true;
    setIsSidebarOpen((open) => !open);
  };
  useEffect(() => {
    if (!wasToggledRef.current) return;
    wasToggledRef.current = false;
    document.querySelector(isSidebarOpen ? '.sidebar-logo .btn-icon' : '.top-navbar .btn-icon')?.focus({ preventScroll: true });
  }, [isSidebarOpen]);

  // Escape closes the menu when it is over the page
  const isDrawerOpen = isSidebarOpen && !isDesktop;
  useEffect(() => {
    if (!isDrawerOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      wasToggledRef.current = true;
      setIsSidebarOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen]);
  // On small screens the drawer closes once a destination is picked.
  const handleNavigate = () => {
    if (!isDesktop) setIsSidebarOpen(false);
  };

  return (
    <div className={`layout-app ${isSidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
      <a
        className="skip-link"
        href="#content"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current.focus();
        }}
      >
        {t('Skip to the content')}
      </a>
      <Sidebar isOpen={isSidebarOpen && !isCovered} onToggleSidebar={toggleSidebar} onNavigate={handleNavigate} />
      <div className="sidebar-backdrop" onClick={toggleSidebar} aria-hidden="true" />

      <div className="content-area" inert={isCovered || isDrawerOpen || isPanelOver}>
        <Navbar isSidebarOpen={isSidebarOpen} onToggleSidebar={toggleSidebar} />

        <main className="main-content" id="content" ref={mainRef} tabIndex={-1}>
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
            <Route path="/activity" element={<ActivityPage />} />
            <Route path="/wrapped" element={<WrappedPage />} />
            {/* Addresses used until 3.1.0 */}
            <Route path="/library" element={<Navigate to="/activity" replace />} />
            <Route path="/stats" element={<Navigate to="/activity?view=statistics" replace />} />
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
