import OptionsMenu from './OptionsMenu.jsx';
import PlaylistPicker from './PlaylistPicker.jsx';

function AddToPlaylistMenu({ songId }) {
  return (
    <OptionsMenu icon="playlist-add" label="Add to playlist">
      {(close) => <PlaylistPicker songId={songId} onClose={close} />}
    </OptionsMenu>
  );
}

export default AddToPlaylistMenu;
