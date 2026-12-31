import { Link, useNavigate } from 'react-router-dom';
import BrandMark from '../Atoms/BrandMark.jsx';
import Button from '../Atoms/generalbutton.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import MenuItem from '../Molecules/menuItem.jsx';
import PlaylistItem from '../Molecules/PlaylistItem.jsx';
import { ADMIN_MENU_GROUP, MENU_GROUPS } from '../../config/menuItems.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { useLibrary } from '../../hooks/useLibrary.js';
import { getPlaylists } from '../../services/playlistService.js';
import { plural, t } from '../../i18n/index.js';
import '../Organisms/Sidebar.css';

// onNavigate: called when a destination is picked
function Sidebar({ isOpen = true, onToggleSidebar, onNavigate }) {
  const navigate = useNavigate();
  const { isServerAdmin } = useAuth();
  const groups = isServerAdmin ? [...MENU_GROUPS, ADMIN_MENU_GROUP] : MENU_GROUPS;
  const { playlistsVersion } = useLibrary();
  const { data: playlists } = useRemoteData(getPlaylists, playlistsVersion);

  const handleNewPlaylist = () => {
    navigate('/playlists?new=1');
    onNavigate?.();
  };

  return (
    <aside className="sidebar" aria-label={t('Main menu')} inert={!isOpen}>
      <div className="sidebar-logo">
        <IconButton icon="menu" label={t('Hide menu')} onClick={onToggleSidebar} />
        <Link to="/" className="brand" onClick={onNavigate}>
          <BrandMark />
        </Link>
      </div>

      <nav className="menu-groups" aria-label={t('Sections')}>
        {groups.map((group) => (
          <div key={group.id}>
            {group.title && (
              <h2 className="menu-group-title" id={`menu-${group.id}`}>
                {group.title}
              </h2>
            )}
            <ul className="menu-list" aria-labelledby={group.title ? `menu-${group.id}` : undefined}>
              {group.items.map((item) => (
                <MenuItem key={item.id} icon={item.icon} label={item.label} to={item.to} onNavigate={onNavigate} />
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <hr className="sidebar-divider" />

      <div className="sidebar-playlists">
        <Button text={t('New playlist')} variant="secondary" icon="plus" onClick={handleNewPlaylist} />
        <ul className="playlist-list">
          {(playlists ?? []).map((playlist) => (
            <PlaylistItem
              key={playlist.id}
              title={playlist.name}
              subtitle={plural(playlist.songCount ?? 0, '{count} song', '{count} songs')}
              to={`/playlist/${playlist.id}`}
              onNavigate={onNavigate}
            />
          ))}
        </ul>
      </div>
    </aside>
  );
}

export default Sidebar;
