import { useId, useLayoutEffect, useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import { useSharedVideo } from '../../hooks/useSharedVideo.js';
import { localized, t } from '../../i18n/index.js';
import '../Organisms/VideoSlot.css';

const ERROR_MESSAGES = localized(() => ({
  1: t('Video loading was cancelled.'),
  2: t('The video download was interrupted (network problem).'),
  3: t("The browser couldn't decode the video: the file is damaged or uses an unsupported codec."),
  4: t("The video couldn't be opened: the format or codec isn't supported (use MP4 with H.264), or the path isn't being served correctly."),
}));

// Slot for the shared video (see SharedVideoProvider). There is a single <video> element, moved here while this slot
// is the active one. variant: 'inline' (left column) | 'full' (video view) | 'mini' (mini player).
function VideoSlot({ video, poster, variant = 'inline', className = '' }) {
  const id = useId();
  const [container, setContainer] = useState(null);
  const { register, unregister, activeId, enabled, holding, errorCode, suspended, poster: activePoster, retry } = useSharedVideo();

  useLayoutEffect(() => {
    if (!container) return undefined;
    register({ id, container, video, poster, variant });
    return () => unregister(id);
  }, [container, id, video, poster, variant, register, unregister]);

  const isActive = activeId === id;
  const image = activePoster || poster;

  return (
    <div className={`video-slot is-${variant} ${className}`.trim()}>
      <div className="video-host" ref={setContainer} />

      {isActive && errorCode !== null && (
        <div className="video-slot-overlay">
          {image && <img className="video-slot-poster" src={image} alt="" />}
          <div className="video-slot-message">
            <p>{ERROR_MESSAGES[errorCode] ?? ERROR_MESSAGES[4]}</p>
            <small className="video-slot-detail">{t('Error')} {errorCode} · {video.url}</small>
            <Button text={t('Retry')} variant="primary" onClick={retry} />
          </div>
        </div>
      )}

      {isActive && errorCode === null && !enabled && (
        <div className="video-slot-overlay">
          {image && <img className="video-slot-poster" src={image} alt="" />}
          <div className="video-slot-message">
            <p>
              {suspended
                ? t('The connection is slow: the video was paused to keep the audio playing.')
                : t("Video available. It isn't loaded automatically to save data.")}
            </p>
            <Button text={suspended ? t('Retry video') : t('Load video')} variant="primary" icon="video" onClick={retry} />
          </div>
        </div>
      )}

      {isActive && holding && (
        <div className="video-slot-hold" role="status">
          {t('Loading video…')}
        </div>
      )}
    </div>
  );
}

export default VideoSlot;
