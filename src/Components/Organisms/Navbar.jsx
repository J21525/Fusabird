import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import SearchBar from '../Molecules/SearchBar.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import ProfileMenu from '../Molecules/ProfileMenu.jsx';
import { useSettings } from '../../hooks/useSettings.js';
import { useUi } from '../../hooks/useUi.js';
import { useReloadData } from '../../hooks/useReloadData.js';
import { t } from '../../i18n/index.js';
import '../Organisms/Navbar.css';

function Navbar({ isSidebarOpen, onToggleSidebar }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const timerRef = useRef(null);
  const { settings } = useSettings();
  const { openSettings, isSettingsOpen } = useUi();
  const { reload, isReloading } = useReloadData();

  const goToSearch = (value) => {
    const text = value.trim();
    if (!text) return;
    // Replace the entry when already searching, so the history doesn't fill up with single keystrokes
    const replace = window.location.pathname === '/search';
    navigate(`/search?q=${encodeURIComponent(text)}`, { replace });
  };

  // Search 400 ms after typing stops
  const handleChange = (value) => {
    setQuery(value);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => goToSearch(value), 400);
  };

  // The search would change the page and close the settings
  useEffect(() => {
    if (isSettingsOpen) clearTimeout(timerRef.current);
  }, [isSettingsOpen]);

  const handleSubmit = () => {
    clearTimeout(timerRef.current);
    goToSearch(query);
  };

  return (
    <header className="top-navbar">
      {!isSidebarOpen && (
        <IconButton icon="menu" label={t('Show menu')} onClick={onToggleSidebar} />
      )}
      <SearchBar value={query} onChange={handleChange} onSubmit={handleSubmit} />

      <div className="navbar-actions">
        {/* Only useful when there is cached data to refresh */}
        {settings.useCache && (
          <span className="navbar-reload">
            <IconButton icon="refresh" label={t('Reload data')} spinning={isReloading} onClick={reload} />
          </span>
        )}
        <span className="navbar-settings">
          <IconButton icon="settings" label={t('Settings')} onClick={openSettings} />
        </span>
        <ProfileMenu />
      </div>
    </header>
  );
}

export default Navbar;
