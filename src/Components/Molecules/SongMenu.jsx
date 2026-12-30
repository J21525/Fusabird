import OptionsMenu, { MenuAction } from './OptionsMenu.jsx';
import PlaylistPicker from './PlaylistPicker.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { mapSongToTrack } from '../../utils/mappers.js';
import { showNotice } from '../../utils/notices.js';

// Mounted only while the menu is open, so rows don't follow every change of the player
function SongActions({ song, onClose }) {
  const { enqueueNext, enqueueLast } = usePlayer();
  const act = (enqueue, text) => {
    enqueue([mapSongToTrack(song)]);
    showNotice(text);
    onClose();
  };
  return (
    <>
      <MenuAction icon="queue-next" label="Play next" onClick={() => act(enqueueNext, `“${song.title}” plays next.`)} />
      <MenuAction icon="queue" label="Add to queue" onClick={() => act(enqueueLast, `“${song.title}” is at the end of the queue.`)} />
      <hr className="menu-divider" />
      <PlaylistPicker songId={song.id} onClose={onClose} />
    </>
  );
}

function SongMenu({ song }) {
  return (
    <OptionsMenu label="Song options" size={20}>
      {(close) => <SongActions song={song} onClose={close} />}
    </OptionsMenu>
  );
}

export default SongMenu;
