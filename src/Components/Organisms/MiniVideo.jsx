import { useLayoutEffect, useRef, useState } from 'react';
import IconButton from '../Atoms/generalIconButton.jsx';
import VideoSlot from './VideoSlot.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { useSettings } from '../../hooks/useSettings.js';
import { useUi } from '../../hooks/useUi.js';
import { useVideoFor } from '../../hooks/useVideoLibrary.js';
import { dbGet, dbSet } from '../../services/appDb.js';
import { t } from '../../i18n/index.js';
import '../Organisms/MiniVideo.css';

const POSITION_KEY = 'mini-video-position';
const DRAG_THRESHOLD = 5;

// Floating mini player (bottom right), shown when the now-playing screen is minimized while watching a video.
// It can be dragged anywhere and the position is remembered. A tap opens the full screen; X closes it and the audio
// keeps playing. Shares its <video> element with the large screen.
function MiniVideo() {
  const { currentTrack: track } = usePlayer();
  const { settings } = useSettings();
  const { isNowPlayingOpen, openNowPlaying, isWatchingVideo, setWatchingVideo } = useUi();
  const video = useVideoFor(track);
  const containerRef = useRef(null);
  const dragRef = useRef(null);
  const [position, setPosition] = useState(() => dbGet(POSITION_KEY));

  const isVisible = Boolean(track && video && !isNowPlayingOpen && isWatchingVideo && settings.musicVideos);

  const clampToScreen = (x, y) => {
    const element = containerRef.current;
    const width = element?.offsetWidth ?? 320;
    const height = element?.offsetHeight ?? 180;
    const bottom = document.querySelector('.player-bar')?.getBoundingClientRect().top ?? window.innerHeight; // never over the bar
    return {
      x: Math.round(Math.min(Math.max(0, x), Math.max(0, window.innerWidth - width))),
      y: Math.round(Math.min(Math.max(0, y), Math.max(0, bottom - height))),
    };
  };

  // Keep the mini player on screen when it appears and when the window shrinks
  const hasPosition = Boolean(position);
  useLayoutEffect(() => {
    if (!hasPosition || !isVisible) return undefined;
    const handleResize = () => setPosition((current) => (current ? clampToScreen(current.x, current.y) : current));
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [hasPosition, isVisible]);

  if (!isVisible) return null;

  const handlePointerDown = (event) => {
    if (event.button !== 0) return;
    const rect = containerRef.current.getBoundingClientRect();
    dragRef.current = { startX: event.clientX, startY: event.clientY, originX: rect.left, originY: rect.top, moved: false, last: null };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    drag.moved = true;
    drag.last = clampToScreen(drag.originX + dx, drag.originY + dy);
    setPosition(drag.last);
  };

  const handlePointerUp = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    if (drag.moved) {
      if (drag.last) dbSet(POSITION_KEY, drag.last);
    } else {
      openNowPlaying(); // a tap without dragging opens the full screen
    }
  };

  const style = position ? { left: position.x, top: position.y, right: 'auto', bottom: 'auto' } : undefined;

  return (
    <div className="mini-video" ref={containerRef} style={style} role="region" aria-label={t('Mini video player')}>
      <VideoSlot key={video.key} video={video} poster={track.coverUrl} variant="mini" />
      <button
        type="button"
        className="mini-video-hit"
        aria-label={t('Open now playing (drag to move)')}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') openNowPlaying();
        }}
      />
      <div className="mini-video-actions">
        <IconButton icon="open-full" label={t('Open now playing')} size={20} onClick={openNowPlaying} />
        <IconButton icon="close" label={t('Close mini video')} size={20} onClick={() => setWatchingVideo(false)} />
      </div>
    </div>
  );
}

export default MiniVideo;
