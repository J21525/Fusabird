import Icon from './generalIcon.jsx';
import LazyImage from './generalLazyImage.jsx';
import { t } from '../../i18n/index.js';
import '../Atoms/generalImage.css'

// variant: album | song | video | mini | icon | large | artist | artist-large
// hasVideo: adds a video badge to the cover.
function CoverImage({ image, alt, variant = 'album', onClick, hasVideo = false }) {
  const isClickable = typeof onClick === 'function';
  const showPlay =
    variant === 'video' || variant === 'song' || variant === 'mini' || (isClickable && variant !== 'icon');

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick(event);
    }
  };

  return (
    <div
      className={`image-frame ${variant}${isClickable ? ' clickable' : ''}`}
      onClick={onClick}
      onKeyDown={isClickable ? handleKeyDown : undefined}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      aria-label={isClickable ? t('Play {name}', { name: alt }) : undefined}
    >
      <LazyImage src={image} alt={alt} className="image" />
      {hasVideo && (
        <span className="video-badge" title={t('Has a music video')} aria-label={t('Has a music video')}>
          <Icon name="video" size={16} />
        </span>
      )}
      {showPlay && (
        <span className="play">
          <Icon name="play" size={24} />
        </span>
      )}
    </div>
  );
}

export default CoverImage;
