import { useLocation, useNavigate } from 'react-router-dom';
import OptionsMenu from './OptionsMenu.jsx';
import MediaActions from './MediaActions.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useLibrary } from '../../hooks/useLibrary.js';
import { deletePlaylist, getPlaylistTracks } from '../../services/playlistService.js';
import { recordPlaylistPlay } from '../../utils/listeningHistory.js';
import { mapSongToTrack } from '../../utils/mappers.js';
import { showNotice } from '../../utils/notices.js';
import { burst } from '../../utils/particles.js';
import { t } from '../../i18n/index.js';

// Mounted only while the menu is open
function PlaylistActions({ playlist, onClose }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { activeProfile } = useAuth();
  const { notifyPlaylistsChanged } = useLibrary();
  const path = `/playlist/${playlist.id}`;
  // The server only lets the owner delete it
  const isOwner = playlist.owner?.toLowerCase() === activeProfile?.username.toLowerCase();

  const remove = async (button) => {
    const card = button.closest('.song-card, .detail-header');
    if (!window.confirm(t('Delete the playlist “{name}”? This can\'t be undone.', { name: playlist.name }))) return;
    try {
      await deletePlaylist(playlist.id);
      burst(card, 'remove');
      notifyPlaylistsChanged();
      if (pathname === path) navigate('/playlists');
    } catch (error) {
      console.error(error);
      showNotice(t("“{name}” couldn't be deleted. Check the connection and try again.", { name: playlist.name }));
    }
  };

  return (
    <MediaActions
      name={playlist.name}
      isEmpty={playlist.songCount === 0}
      loadTracks={async () => (await getPlaylistTracks(playlist.id)).map(mapSongToTrack)}
      links={[{ icon: 'playlist', label: t('Go to playlist'), to: path }]}
      removal={isOwner && { icon: 'trash', label: t('Delete playlist'), run: remove }}
      onStart={() => recordPlaylistPlay(playlist)}
      onClose={onClose}
    />
  );
}

// playlist: { id, name, owner, songCount }
function PlaylistMenu({ playlist }) {
  return (
    <OptionsMenu label={t('Options for {name}', { name: playlist.name })}>
      {(close) => <PlaylistActions playlist={playlist} onClose={close} />}
    </OptionsMenu>
  );
}

export default PlaylistMenu;
