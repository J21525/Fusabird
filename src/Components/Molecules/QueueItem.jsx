import Icon from '../Atoms/generalIcon.jsx';
import Text from '../Atoms/generalText.jsx';
import LazyImage from '../Atoms/generalLazyImage.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import { formatTime } from '../../utils/formatTime.js';
import '../Molecules/QueueItem.css';

// onGrab, onGrabKey: pointer and keyboard events of the handle that moves the song (without onGrab there is no handle)
function QueueItem({ track, isActive, onSelect, onRemove, onGrab, onGrabKey, ref }) {
  const handleClick = (event) => {
    if (event.target.closest('button')) return;
    onSelect();
  };

  return (
    <li ref={ref} className={`queue-item${isActive ? ' active' : ''}`} onClick={handleClick}>
      {onGrab && (
        <button
          type="button"
          className="queue-item-grip"
          aria-label={`Move ${track.title}. Drag it or use the up and down arrows`}
          onPointerDown={onGrab}
          onKeyDown={onGrabKey}
        >
          <Icon name="grip" size={20} />
        </button>
      )}
      <LazyImage className="queue-item-cover" src={track.coverUrl} />
      <div className="queue-item-info">
        <Text text={track.title} variant="song" />
        <Text text={track.artist} />
      </div>
      <span className="queue-item-duration">{formatTime(track.duration)}</span>
      {onRemove && (
        <IconButton icon="close" label="Remove from queue" size={18} onClick={onRemove} />
      )}
    </li>
  );
}

export default QueueItem;
