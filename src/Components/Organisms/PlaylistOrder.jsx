import { useRef, useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import LazyImage from '../Atoms/generalLazyImage.jsx';
import Text from '../Atoms/generalText.jsx';
import Dialog from '../Molecules/Dialog.jsx';
import { useListDrag } from '../../hooks/useListDrag.js';
import { savePlaylistOrder } from '../../services/playlistService.js';
import { getSongCoverUrl } from '../../utils/mappers.js';
import { t } from '../../i18n/index.js';
import '../Molecules/QueueItem.css';
import './PlaylistDialogs.css';

// Orders a playlist by hand
function PlaylistOrder({ playlist, onSaved, onClose }) {
  const [rows, setRows] = useState(() => playlist.entry.map((song, index) => ({ key: index, song })));
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const bodyRef = useRef(null);
  const drag = useListDrag(bodyRef, (from, to) =>
    setRows((current) => {
      const next = [...current];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    }),
  );

  const save = async () => {
    setIsBusy(true);
    setError('');
    try {
      await savePlaylistOrder(playlist.id, rows.map((row) => row.song.id));
      onSaved();
      onClose();
    } catch (caught) {
      setError(caught.message);
      setIsBusy(false);
    }
  };

  return (
    <Dialog
      title={t('Change order')}
      onClose={onClose}
      bodyRef={bodyRef}
      footer={
        <>
          {error && <p className="dialog-error" role="alert">{error}</p>}
          <Button text={t('Cancel')} onClick={onClose} />
          <Button text={t('Save')} variant="primary" disabled={isBusy} onClick={save} />
        </>
      }
    >
      <ul className="playlist-rows">
        {rows.map(({ key, song }, index) => (
          <li key={key} className="queue-item">
            <button
              type="button"
              className="queue-item-grip"
              aria-label={t('Move {name}. Drag it or use the up and down arrows', { name: song.title })}
              onPointerDown={(event) => drag.start(event, index)}
              onKeyDown={(event) => drag.moveWithKeys(event, index, rows.length)}
            >
              <Icon name="grip" size={20} />
            </button>
            <LazyImage className="queue-item-cover" src={getSongCoverUrl(song, 100)} />
            <div className="queue-item-info">
              <Text text={song.title} variant="song" />
              <Text text={song.artist} />
            </div>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

export default PlaylistOrder;
