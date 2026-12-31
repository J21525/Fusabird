import Button from '../Atoms/generalbutton.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import LazyImage from '../Atoms/generalLazyImage.jsx';
import Text from '../Atoms/generalText.jsx';
import { getSongCoverUrl } from '../../utils/mappers.js';
import { t } from '../../i18n/index.js';
import '../Molecules/QueueItem.css';
import '../Organisms/PlaylistDialogs.css';

// Song with a button that adds it to a playlist. state: undefined, 'busy', 'done' or 'repeated'
function SongToAdd({ song, state, onAdd }) {
  return (
    <li className="queue-item">
      <LazyImage className="queue-item-cover" src={getSongCoverUrl(song, 100)} />
      <div className="queue-item-info">
        <Text text={song.title} variant="song" />
        <Text text={state === 'repeated' ? t('Already in the playlist') : song.artist} />
      </div>
      {state === 'done' ? (
        <span className="is-done">
          <Icon name="check" size={18} />
          {t('Added')}
        </span>
      ) : (
        <Button text={state === 'repeated' ? t('Add again') : t('Add')} disabled={state === 'busy'} onClick={onAdd} />
      )}
    </li>
  );
}

export default SongToAdd;
