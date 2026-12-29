import Text from '../Atoms/generalText.jsx';
import LazyImage from '../Atoms/generalLazyImage.jsx';
import TextLink from '../Atoms/generalLink.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import AddToPlaylistMenu from './AddToPlaylistMenu.jsx';
import { useVideoFor } from '../../hooks/useVideoLibrary.js';
import { getSongCoverUrl } from '../../utils/mappers.js';
import { formatTime } from '../../utils/formatTime.js';
import '../Molecules/TrackRow.css';

// song: a song as returned by the server
// lead: 'number' (track number) or 'cover'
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
}) {
  // Clicking the row plays it, unless the click landed on a link or button
  const video = useVideoFor(song);

  const handleRowClick = (event) => {
    if (event.target.closest('a, button, input')) return;
    onPlay();
  };

  return (
    <li className={`track-row${isActive ? ' active' : ''}`} onClick={handleRowClick}>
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
        <Text text={song.title} variant="song" />
        <Text>
          {song.artistId ? (
            <TextLink text={song.artist} to={`/artist/${song.artistId}`} />
          ) : (
            song.artist
          )}
        </Text>
      </div>

      {showAlbum && (
        <div className="track-row-cell col-album">
          {song.albumId ? <TextLink text={song.album} to={`/album/${song.albumId}`} /> : song.album}
        </div>
      )}

      <span className="track-row-cell col-time">
        {video && (
          <span className="track-row-video" title="Has a music video" aria-label="Has a music video">
            <Icon name="video" size={16} />
          </span>
        )}
        {formatTime(song.duration)}
      </span>

      <div className="track-row-heart">
        <IconButton
          icon={isFavorite ? 'heart' : 'heart-outline'}
          label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          active={isFavorite}
          size={20}
          onClick={() => onToggleFavorite(song)}
        />
      </div>

      {showPlays && <span className="track-row-cell col-plays">{song.playCount ?? 0}</span>}

      <div className="track-row-actions">
        {onRemove ? (
          <IconButton icon="close" label="Remove from playlist" size={20} onClick={onRemove} />
        ) : (
          <AddToPlaylistMenu songId={song.id} />
        )}
      </div>
    </li>
  );
}

export default TrackRow;
