import { useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import VideoSlot from './VideoSlot.jsx';
import { SYNC_ADJUST_STEPS } from '../../config/musicVideos.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useSharedVideo } from '../../hooks/useSharedVideo.js';
import { t } from '../../i18n/index.js';
import '../Organisms/MusicVideoPlayer.css';

// Music video, used in the left column ("inline") and in the two-column video view ("full"). Administrators can also
// adjust its sync, which is saved for everyone.
function MusicVideoPlayer({ video, poster, variant = 'inline', className = '' }) {
  const { isServerAdmin } = useAuth();
  const { getAdjust, setAdjust, adjustError } = useSharedVideo();
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const adjust = getAdjust(video);

  const changeAdjust = (delta) => setAdjust(video.key, delta === 0 ? 0 : Math.round((adjust + delta) * 10) / 10);

  return (
    <div className={`music-video ${className}`.trim()}>
      <VideoSlot video={video} poster={poster} variant={variant} />

      {isServerAdmin && (
        <button type="button" className="music-video-sync-toggle" onClick={() => setIsPanelOpen((open) => !open)}>
          {isPanelOpen ? t('Hide sync') : `${t('Sync')}${adjust !== 0 ? ` (${adjust > 0 ? '+' : ''}${adjust.toFixed(1)} s)` : ''}`}
        </button>
      )}

      {isServerAdmin && isPanelOpen && (
        <div className="music-video-sync" role="group" aria-label={t('Video sync')}>
          {SYNC_ADJUST_STEPS.map((step) => (
            <Button key={step} text={`${step > 0 ? '+' : ''}${step} s`} onClick={() => changeAdjust(step)} />
          ))}
          <Button text={t('Reset')} onClick={() => changeAdjust(0)} />
          <p className="music-video-sync-help">{t('+ moves the video ahead, − moves it back. It is added to the automatic sync and saved for every user.')}</p>
          {adjustError && <p className="music-video-sync-help" role="alert">{adjustError}</p>}
        </div>
      )}
    </div>
  );
}

export default MusicVideoPlayer;
