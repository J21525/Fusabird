import OptionsMenu from './OptionsMenu.jsx';
import PlaylistPicker from './PlaylistPicker.jsx';
import { t } from '../../i18n/index.js';

function AddToPlaylistMenu({ songId }) {
  return (
    <OptionsMenu icon="playlist-add" label={t('Add to playlist')}>
      {(close) => <PlaylistPicker loadSongIds={async () => [songId]} onClose={close} />}
    </OptionsMenu>
  );
}

export default AddToPlaylistMenu;
