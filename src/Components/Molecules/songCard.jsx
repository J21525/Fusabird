import CoverImage from '../Atoms/generalImage.jsx';
import Text from '../Atoms/generalText.jsx';
import TextLink from '../Atoms/generalLink.jsx';
import { useVideoFor } from '../../hooks/useVideoLibrary.js';
import { getImageUrl } from '../../services/appDb.js';
import '../Molecules/songCard.css';

function SongCard({
  cover,
  title,
  subtitle,
  variant = 'song',
  onPlay,
  titleTo,
  artist,
  subtitlePrefix = '',
  subtitleSuffix = '',
  track = null,
  video = null,
  previewVideo = false,
}) {
  // Video sections pass the video and show a frame of it; everywhere else the card only gets the badge.
  const matchedVideo = useVideoFor(track);
  const cardVideo = video ?? matchedVideo;
  // Frame captured locally during video sync, so it costs no network traffic
  const thumbnail = cardVideo ? getImageUrl(`vthumb:${cardVideo.key}`) : null;
  return (
    <div className={`song-card song-card-${variant}`}>
      {/* Cover: plays the item */}
      <CoverImage
        image={previewVideo && thumbnail ? thumbnail : cover}
        alt={title}
        variant={variant}
        onClick={onPlay}
        hasVideo={Boolean(cardVideo) && !(previewVideo && thumbnail)}
      />

      {/* Title: links to the album, or plain text when there's no destination */}
      {titleTo ? (
        <TextLink text={title} to={titleTo} variant="song" />
      ) : (
        <Text text={title} variant="song" />
      )}

      {/* Artist: links to the artist page */}
      {artist ? (
        <Text>
          {subtitlePrefix}
          <TextLink text={artist.name} to={`/artist/${artist.id}`} />
          {subtitleSuffix}
        </Text>
      ) : (
        <Text text={subtitle} />
      )}
    </div>
  );
}

export default SongCard;
