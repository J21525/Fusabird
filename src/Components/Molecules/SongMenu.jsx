import OptionsMenu, { MenuAction } from './OptionsMenu.jsx';
import PlaylistPicker from './PlaylistPicker.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { mapSongToTrack } from '../../utils/mappers.js';
import { showNotice } from '../../utils/notices.js';

// Mounted only while the menu is open, so rows don't follow every change of the player
function SongActions({ song, onRemove, onClose }) {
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
      {onRemove && (
        <MenuAction
          icon="close"
          label="Remove from this playlist"
          onClick={(event) => {
            onRemove(event.currentTarget.closest('li'));
            onClose();
          }}
        />
      )}
      <hr className="menu-divider" />
      <PlaylistPicker songId={song.id} onClose={onClose} />
    </>
  );
}

// onRemove(row): only in a playlist
function SongMenu({ song, onRemove }) {
  return (
    <OptionsMenu label={`Options for ${song.title}`} size={20}>
      {(close) => <SongActions song={song} onRemove={onRemove} onClose={close} />}
    </OptionsMenu>
  );
}

export default SongMenu;
