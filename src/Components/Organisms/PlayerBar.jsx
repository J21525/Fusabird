import { useLayoutEffect, useRef } from 'react';
import Text from '../Atoms/generalText.jsx';
import TextLink from '../Atoms/generalLink.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import VolumeControl from '../Molecules/VolumeControl.jsx';
import ProgressBar from '../Molecules/ProgressBar.jsx';
import AddToPlaylistMenu from '../Molecules/AddToPlaylistMenu.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { usePlayback } from '../../hooks/usePlayback.js';
import { useUi } from '../../hooks/useUi.js';
import { useFavorites } from '../../hooks/useFavorites.js';
import { shortcutOf } from '../../config/shortcuts.js';
import { useTrackMotion } from '../../hooks/useTabMotion.js';
import { localized, t } from '../../i18n/index.js';
import '../Organisms/PlayerBar.css';

const REPEAT_LABELS = localized(() => ({
  off: t('Repeat: off'),
  all: t('Repeat: all'),
  one: t('Repeat: one'),
}));

// Player bar: the grid's permanent footer rather than an overlay.
// Left: cover and track info. Center: controls and progress. Right: actions.
function PlayerBar() {
  const {
    currentTrack: track,
    currentIndex,
    isShuffled,
    repeatMode,
    playNext,
    toggleShuffle,
    cycleRepeatMode,
  } = usePlayer();
  const {
    isPlaying,
    currentTime,
    duration,
    bufferedRanges,
    isBuffering,
    volume,
    isMuted,
    seekTo,
    togglePlay,
    stop,
    previous,
    changeVolume,
    toggleMute,
  } = usePlayback();
  const { sidePanel, toggleSidePanel, isNowPlayingOpen, openNowPlaying, closeNowPlaying } = useUi();
  const { isFavorite, toggleFavorite } = useFavorites();

  const infoRef = useRef(null);
  useTrackMotion(infoRef, track?.id, currentIndex, '.player-cover, .player-info-text', 20);

  // What floats over the page stays above the bar, whose height depends on the screen
  const barRef = useRef(null);
  const hasTrack = Boolean(track);
  useLayoutEffect(() => {
    if (!hasTrack) return undefined;
    const root = document.documentElement;
    const measure = () => root.style.setProperty('--player-height', `${Math.round(window.innerHeight - barRef.current.getBoundingClientRect().top)}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(barRef.current);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      root.style.removeProperty('--player-height');
    };
  }, [hasTrack]);

  if (!track) return null;

  const favorite = isFavorite(track);

  return (
    <footer className="player-bar" ref={barRef}>
      <div className="player-info" ref={infoRef}>
        <button
          type="button"
          className="player-cover-button"
          onClick={isNowPlayingOpen ? closeNowPlaying : openNowPlaying}
          aria-label={isNowPlayingOpen ? t('Return to the page') : t('Open now playing')}
        >
          <img className="player-cover" src={track.coverUrl} alt="" />
        </button>
        <div className="player-info-text">
          {track.albumId ? (
            <TextLink text={track.title} to={`/album/${track.albumId}`} variant="song" />
          ) : (
            <Text text={track.title} variant="song" />
          )}
          {track.artistId ? (
            <Text>
              <TextLink text={track.artist} to={`/artist/${track.artistId}`} />
            </Text>
          ) : (
            <Text text={track.artist} />
          )}
          {track.album && <Text text={track.album} />}
        </div>
      </div>

      <div className="player-center">
        <div className="player-controls">
          <IconButton icon="stop" label={t('Stop')} shortcut={shortcutOf('stop')} onClick={stop} />
          <IconButton
            icon="shuffle"
            label={isShuffled ? t('Turn shuffle off') : t('Turn shuffle on')}
            shortcut={shortcutOf('shuffle')}
            active={isShuffled}
            onClick={toggleShuffle}
          />
          <IconButton icon="previous" label={t('Previous track')} shortcut={shortcutOf('previous')} onClick={previous} />
          <IconButton
            icon={isPlaying ? 'pause' : 'play'}
            label={isPlaying ? t('Pause') : t('Play')}
            shortcut={shortcutOf('playPause')}
            onClick={togglePlay}
            large
          />
          <IconButton icon="next" label={t('Next track')} shortcut={shortcutOf('next')} onClick={playNext} />
          <IconButton
            icon={repeatMode === 'one' ? 'repeat-one' : 'repeat'}
            label={REPEAT_LABELS[repeatMode]}
            shortcut={shortcutOf('repeat')}
            active={repeatMode !== 'off'}
            onClick={cycleRepeatMode}
          />
        </div>
        <ProgressBar
          currentTime={currentTime}
          duration={duration}
          onSeek={seekTo}
          buffered={bufferedRanges}
          isBuffering={isBuffering}
        />
      </div>

      <div className="player-actions">
        <VolumeControl
          volume={volume}
          isMuted={isMuted}
          onVolumeChange={changeVolume}
          onToggleMute={toggleMute}
        />
        <span className="player-heart">
          <IconButton
            icon={favorite ? 'heart' : 'heart-outline'}
            label={favorite ? t('Remove from favorites') : t('Add to favorites')}
            shortcut={shortcutOf('favorite')}
            active={favorite}
            onClick={(event) => toggleFavorite(track, event.currentTarget)}
          />
        </span>
        <AddToPlaylistMenu songId={track.id} />
        <span className="player-lyrics">
          <IconButton
            icon="lyrics"
            label={t('Lyrics')}
            shortcut={shortcutOf('lyrics')}
            active={sidePanel === 'lyrics'}
            onClick={() => toggleSidePanel('lyrics')}
          />
        </span>
        <span className="player-queue">
          <IconButton
            icon="queue"
            label={t('Queue')}
            shortcut={shortcutOf('queue')}
            active={sidePanel === 'queue'}
            onClick={() => toggleSidePanel('queue')}
          />
        </span>
        <span className="player-expand">
          <IconButton
            icon="expand"
            label={isNowPlayingOpen ? t('Close now playing') : t('Now playing screen')}
            shortcut={shortcutOf('nowPlaying')}
            active={isNowPlayingOpen}
            onClick={isNowPlayingOpen ? closeNowPlaying : openNowPlaying}
          />
        </span>
      </div>
    </footer>
  );
}

export default PlayerBar;
