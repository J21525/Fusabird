import AlbumMenu from './AlbumMenu.jsx';
import PlaylistMenu from './PlaylistMenu.jsx';
import CoverImage from '../Atoms/generalImage.jsx';
import Text from '../Atoms/generalText.jsx';
import TextLink from '../Atoms/generalLink.jsx';
import { useVideoFor } from '../../hooks/useVideoLibrary.js';
import { readText } from '../../i18n/index.js';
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
  album = null,
  playlist = null,
}) {
  // Video sections pass the video and show a frame of it; everywhere else the card only gets the badge.
  const matchedVideo = useVideoFor(track);
  const cardVideo = video ?? matchedVideo;
  const thumbnail = cardVideo?.thumbnail ?? null;
  return (
    <div className={`song-card song-card-${variant}`}>
      {/* Cover: plays the item */}
      <div className="song-card-cover">
        <CoverImage
          image={previewVideo && thumbnail ? thumbnail : cover}
          alt={title}
          variant={variant}
          onClick={onPlay}
          hasVideo={Boolean(cardVideo) && !(previewVideo && thumbnail)}
        />
        {(album || playlist) && (
          <div className="song-card-options">
            {album ? <AlbumMenu album={album} /> : <PlaylistMenu playlist={playlist} />}
          </div>
        )}
      </div>

      {/* Title: links to the album, or plain text when there's no destination */}
      {titleTo ? (
        <TextLink text={title} to={titleTo} variant="song" />
      ) : (
        <Text text={title} variant="song" />
      )}

      {/* Artist: links to the artist page */}
      {artist ? (
        <Text>
          {readText(subtitlePrefix)}
          <TextLink text={artist.name} to={`/artist/${artist.id}`} />
          {readText(subtitleSuffix)}
        </Text>
      ) : (
        <Text text={readText(subtitle)} />
      )}
    </div>
  );
}

export default SongCard;
