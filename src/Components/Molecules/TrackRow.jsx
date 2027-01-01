import Text from '../Atoms/generalText.jsx';
import LazyImage from '../Atoms/generalLazyImage.jsx';
import TextLink from '../Atoms/generalLink.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import RowTitle from '../Atoms/RowTitle.jsx';
import SongMenu from './SongMenu.jsx';
import { useSwipe } from '../../hooks/useSwipe.js';
import { useVideoFor } from '../../hooks/useVideoLibrary.js';
import { getSongCoverUrl } from '../../utils/mappers.js';
import { formatTime } from '../../utils/formatTime.js';
import { burst } from '../../utils/particles.js';
import { t } from '../../i18n/index.js';
import '../Molecules/QueueItem.css';
import '../Molecules/TrackRow.css';

// song: a song as returned by the server
// lead: 'number' (track number) or 'cover'. note: a short text under the artist
// grip: { onPointerDown, onKeyDown }, to move the row by hand. place: see SongMenu
function TrackRow({
  song,
  index,
  lead = 'number',
  isActive = false,
  isFavorite = false,
  showAlbum = false,
  showPlays = false,
  onPlay,
  onToggleFavorite,
  onRemove,
  onPlayNext,
  note,
  grip,
  place,
}) {
  // Clicking the row plays it, unless the click landed on a link or button
  const video = useVideoFor(song);

  const handleRowClick = (event) => {
    if (event.target.closest('a, button, input, [popover]')) return;
    onPlay();
  };

  const heartOf = (row) => row.querySelector('.track-row-heart button');
  const startSwipe = useSwipe({
    right: { run: (row) => { burst(heartOf(row), 'add'); onPlayNext(song); } },
    left: { run: (row) => onToggleFavorite(song, heartOf(row)) },
  });

  const remove = (row) => {
    burst(row, 'remove');
    onRemove();
  };

  return (
    <li
      className={`track-row${isActive ? ' active' : ''}`}
      onClick={handleRowClick}
      onPointerDown={startSwipe}
      data-swipe-right={t('Play next')}
      data-swipe-left={isFavorite ? t('Remove from favorites') : t('Favorite')}
    >
      {grip && (
        <button type="button" className="queue-item-grip" aria-label={t('Move {name}. Drag it or use the up and down arrows', { name: song.title })} {...grip}>
          <Icon name="grip" size={20} />
        </button>
      )}
      <div className="track-row-lead">
        {lead === 'cover' ? (
          <LazyImage className="track-row-cover" src={getSongCoverUrl(song, 100)} />
        ) : isActive ? (
          <Icon name="play" size={16} />
        ) : (
          <span>{index + 1}</span>
        )}
      </div>

      <div className="track-row-main">
        <RowTitle text={song.title} isActive={isActive} onPlay={onPlay} />
        <Text>
          {song.artistId ? (
            <TextLink text={song.artist} to={`/artist/${song.artistId}`} />
          ) : (
            song.artist
          )}
        </Text>
        {note && <Text text={note} />}
      </div>

      {showAlbum && (
        <div className="track-row-cell col-album">
          {song.albumId ? <TextLink text={song.album} to={`/album/${song.albumId}`} /> : song.album}
        </div>
      )}

      <span className="track-row-cell col-time">
        {video && (
          <span className="track-row-video" title={t('Has a music video')} aria-label={t('Has a music video')}>
            <Icon name="video" size={16} />
          </span>
        )}
        {formatTime(song.duration)}
      </span>

      <div className="track-row-heart">
        <IconButton
          icon={isFavorite ? 'heart' : 'heart-outline'}
          label={isFavorite ? t('Remove from favorites') : t('Add to favorites')}
          active={isFavorite}
          size={20}
          onClick={(event) => onToggleFavorite(song, event.currentTarget)}
        />
      </div>

      {showPlays && <span className="track-row-cell col-plays">{song.playCount ?? 0}</span>}

      <div className="track-row-actions">
        <SongMenu song={song} place={place} onRemove={onRemove && remove} />
        {onRemove && (
          <span className="track-row-remove">
            <IconButton
              icon="close"
              label={t('Remove from playlist')}
              size={20}
              onClick={(event) => remove(event.currentTarget.closest('li'))}
            />
          </span>
        )}
      </div>
    </li>
  );
}

export default TrackRow;
