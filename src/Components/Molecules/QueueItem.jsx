import Icon from '../Atoms/generalIcon.jsx';
import RowTitle from '../Atoms/RowTitle.jsx';
import Text from '../Atoms/generalText.jsx';
import LazyImage from '../Atoms/generalLazyImage.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import { useSwipe } from '../../hooks/useSwipe.js';
import { burst } from '../../utils/particles.js';
import { formatTime } from '../../utils/formatTime.js';
import { t } from '../../i18n/index.js';
import '../Molecules/QueueItem.css';

// onGrab, onGrabKey: pointer and keyboard events of the handle that moves the song (without onGrab there is no handle)
function QueueItem({ track, isActive, onSelect, onRemove, onPlayNext, onGrab, onGrabKey, ref }) {
  const handleClick = (event) => {
    if (event.target.closest('button')) return;
    onSelect();
  };

  const startSwipe = useSwipe({
    right: onPlayNext && { run: () => onPlayNext() },
    left: onRemove && {
      run: (row) => {
        burst(row, 'remove');
        onRemove();
      },
      leaves: true,
    },
  });

  return (
    <li
      ref={ref}
      className={`queue-item${isActive ? ' active' : ''}`}
      onClick={handleClick}
      onPointerDown={onRemove ? startSwipe : undefined}
      data-swipe-right={onPlayNext && t('Play next')}
      data-swipe-left={onRemove && t('Remove')}
    >
      {onGrab && (
        <button
          type="button"
          className="queue-item-grip"
          aria-label={t('Move {name}. Drag it or use the up and down arrows', { name: track.title })}
          onPointerDown={onGrab}
          onKeyDown={onGrabKey}
        >
          <Icon name="grip" size={20} />
        </button>
      )}
      <LazyImage className="queue-item-cover" src={track.coverUrl} />
      <div className="queue-item-info">
        <RowTitle text={track.title} isActive={isActive} onPlay={onSelect} />
        <Text text={track.artist} />
      </div>
      <span className="queue-item-duration">{formatTime(track.duration)}</span>
      {onRemove && (
        <IconButton
          icon="close"
          label={t('Remove from queue')}
          size={18}
          onClick={(event) => {
            burst(event.currentTarget.closest('li'), 'remove');
            onRemove();
          }}
        />
      )}
    </li>
  );
}

export default QueueItem;
