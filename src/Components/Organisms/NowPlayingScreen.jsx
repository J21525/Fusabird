import { useEffect, useRef, useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import TextLink from '../Atoms/generalLink.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import LyricsView from './LyricsView.jsx';
import QueueView from './QueueView.jsx';
import SuggestedQueueView from './SuggestedQueueView.jsx';
import PlaybackControlsView from './PlaybackControlsView.jsx';
import TrackDetailsView from './TrackDetailsView.jsx';
import AudioVisualizerView from './AudioVisualizerView.jsx';
import NowPlayingSettings from './NowPlayingSettings.jsx';
import MusicVideoPlayer from './MusicVideoPlayer.jsx';
import { useVideoFor } from '../../hooks/useVideoLibrary.js';
import { findShortcutAction, isTypingTarget, shortcutOf } from '../../config/shortcuts.js';
import { VIDEO_SIZE_OPTIONS } from '../../config/musicVideos.js';
import { usePlayer } from '../../hooks/usePlayer.js';
import { usePlayback } from '../../hooks/usePlayback.js';
import { useUi } from '../../hooks/useUi.js';
import { useSettings } from '../../hooks/useSettings.js';
import { useMediaQuery } from '../../hooks/useMediaQuery.js';
import { useTabMotion, useTrackMotion } from '../../hooks/useTabMotion.js';
import { useCoverColor } from '../../hooks/useCoverColor.js';
import {
  ACCENT_OPTIONS,
  COVER_SIZE_OPTIONS,
  LYRICS_FONT_OPTIONS,
  LYRICS_SIZE_OPTIONS,
} from '../../config/nowPlayingOptions.js';
import { getSongCoverUrl } from '../../utils/mappers.js';
import { plural, t } from '../../i18n/index.js';
import '../Organisms/NowPlayingScreen.css';

// Views in the order of the icons at the bottom. title: heading on portrait screens
const SIDE_VIEWS = [
  { id: 'queue', icon: 'queue', label: t('Show queue'), title: t('Queue') },
  { id: 'suggested', icon: 'mix', label: t('Show suggested queue'), title: t('Suggested queue') },
  { id: 'lyrics', icon: 'lyrics', label: t('Show lyrics'), title: t('Lyrics') },
  { id: 'playback', icon: 'tune', label: t('Playback controls'), title: t('Playback controls') },
  { id: 'details', icon: 'info', label: t('Full track details'), title: t('Track details') },
  { id: 'visualizer', icon: 'equalizer', label: t('Audio visualizer'), title: t('Visualizer') },
];

// Portrait screens have room for one thing at a time, so the cover is another view
const COVER_VIEW = { id: 'cover', icon: 'music-note', label: t('Show cover'), title: t('Now playing') };
const COMPACT_QUERY = '(max-width: 1023px) and (orientation: portrait), (max-width: 559px)';

// Only offered when the song has a music video
const VIDEO_VIEW = { id: 'video', icon: 'video', label: t('Watch the video here') };

const VIEW_ORDER = [COVER_VIEW, ...SIDE_VIEWS].map(({ id }) => ({ value: id }));
const MODES = [{ value: 'settings' }, { value: 'video' }, { value: 'song' }];

const findOption = (options, value) => options.find((option) => option.value === value) ?? options[0];

// Now-playing screen: cover and details on the left; lyrics, queue, suggested queue, controls, track details
// or visualizer on the right. On portrait screens (compact) there is one view at a time, and the player bar has the
// name of the song. It fills the content area but leaves the player bar visible.
function NowPlayingScreen() {
  const { currentTrack: track, currentIndex } = usePlayer();
  const { currentTime, seekTo } = usePlayback();
  const { isNowPlayingOpen, closeNowPlaying, setWatchingVideo } = useUi();
  const { settings, updateSetting } = useSettings();
  const [sideView, setSideView] = useState(null); // null: the default one
  const [isSettingsView, setIsSettingsView] = useState(false);
  const isCompact = useMediaQuery(COMPACT_QUERY);

  // Matched by folder and file name
  const matchedVideo = useVideoFor(track);
  const videoOn = Boolean(matchedVideo) && settings.musicVideos;
  // In the video view the video takes both columns; otherwise it goes in the left one.
  const videoOnly = videoOn && !isCompact && sideView === 'video';
  const videoInMain = videoOn && !videoOnly;
  const views = isCompact ? [COVER_VIEW, ...SIDE_VIEWS] : SIDE_VIEWS;
  const activeSideView = views.some((view) => view.id === sideView) ? sideView : isCompact ? 'cover' : 'lyrics';
  const showsMain = !isCompact || activeSideView === 'cover';

  const bodyRef = useRef(null);
  const mainRef = useRef(null);
  const sideRef = useRef(null);
  useTabMotion(bodyRef, isSettingsView ? 'settings' : videoOnly ? 'video' : 'song', MODES);
  useTabMotion(sideRef, activeSideView, VIEW_ORDER);
  useTrackMotion(mainRef, track?.id, currentIndex, '.now-playing-cover, .now-playing-info, .now-playing-chips', 48);

  // Minimizing the screen while watching a video brings up the mini player
  useEffect(() => {
    if (isNowPlayingOpen) setWatchingVideo(videoOn);
  }, [isNowPlayingOpen, videoOn, setWatchingVideo]);

  const options = settings.nowPlaying;
  const accentOption = findOption(ACCENT_OPTIONS, options.accent);
  const coverColor = useCoverColor(track?.coverUrl, accentOption.value === 'cover');

  // Escape closes the screen; L and Q switch the side view
  useEffect(() => {
    if (!isNowPlayingOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') closeNowPlaying();
      if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
      // Side view shortcuts (useShortcuts handles the rest)
      const action = findShortcutAction(event);
      if (action === 'lyrics' || action === 'queue') {
        setSideView(action);
        setIsSettingsView(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isNowPlayingOpen, closeNowPlaying]);

  if (!isNowPlayingOpen || !track) return null;

  const accentColor = accentOption.color ?? coverColor ?? '#ffffff';
  const screenStyle = {
    '--np-accent': accentColor,
    '--np-lyrics-font': findOption(LYRICS_FONT_OPTIONS, options.lyricsFont).stack,
    '--np-lyrics-scale': findOption(LYRICS_SIZE_OPTIONS, options.lyricsSize).scale,
    '--np-lyrics-align': options.lyricsAlign,
    '--np-cover-size': findOption(COVER_SIZE_OPTIONS, options.coverSize).size,
    '--video-scale': findOption(VIDEO_SIZE_OPTIONS, settings.videoSize).scale,
  };

  const { elements } = options;
  const chips = [
    elements.year && track.year,
    elements.format && track.suffix?.toUpperCase(),
    elements.genre && track.genre,
    elements.bitrate && track.bitRate ? `${track.bitRate} kbps` : null,
    elements.plays && track.playCount != null ? plural(track.playCount, '{count} play', '{count} plays') : null,
  ].filter(Boolean);
  // "Show details with video" can hide the title and details while the video is in the left column
  const infoHidden = videoInMain && !settings.videoShowInfo;
  const hasInfo = !isCompact && !infoHidden && (elements.title || elements.artist || elements.album);

  const selectView = (viewId) => {
    if (viewId === 'video') updateSetting('musicVideos', true);
    setSideView(viewId);
    setIsSettingsView(false);
  };

  // Audio only / watch video switch (above the left column, or centered in the video view)
  const modeSwitch = matchedVideo ? (
    <div className="now-playing-mode" role="group" aria-label={t('Playback mode')}>
      <IconButton
        icon="headphones"
        label={t('Audio only')}
        shortcut={shortcutOf('video')}
        active={!videoOn}
        onClick={() => {
          updateSetting('musicVideos', false);
          if (sideView === 'video') setSideView(null);
        }}
      />
      <IconButton icon="video" label={t('Watch music video')} shortcut={shortcutOf('video')} active={videoOn} onClick={() => updateSetting('musicVideos', true)} />
    </div>
  ) : null;

  const videoCaption =
    settings.videoShowInfo && elements.title ? (
      <div className="now-playing-video-caption">
        <strong>{track.title}</strong>
        <span>{[elements.artist && track.artist, elements.album && track.album].filter(Boolean).join(' · ')}</span>
      </div>
    ) : null;

  const renderSideView = () => {
    switch (activeSideView) {
      case 'queue':
        return <QueueView />;
      case 'suggested':
        return <SuggestedQueueView track={track} />;
      case 'playback':
        return <PlaybackControlsView />;
      case 'details':
        return <TrackDetailsView track={track} />;
      case 'visualizer':
        return <AudioVisualizerView color={accentColor} />;
      default:
        return <LyricsView trackId={track.id} currentTime={currentTime} onSeek={seekTo} variant="screen" />;
    }
  };

  return (
    <section
      className={`now-playing background-${options.background}${isCompact ? ' is-compact' : ''}${showsMain && !isSettingsView ? ' shows-main' : ''}`}
      style={screenStyle}
      aria-label={t('Now playing')}
    >
      {/* Backdrop: heavily blurred copy of the cover */}
      {options.background === 'cover' && <img key={track.coverUrl} className="now-playing-backdrop" src={track.coverUrl} alt="" />}
      <div className="now-playing-shade" />

      <div className="now-playing-top">
        <IconButton icon="chevron-down" label={t('Close now playing')} shortcut={shortcutOf('close')} onClick={closeNowPlaying} />
        {isCompact && (
          <h2 className="now-playing-heading">
            {isSettingsView
              ? t('Settings')
              : activeSideView === 'cover' && options.elements.album && track.album
                ? track.album
                : views.find((view) => view.id === activeSideView).title}
          </h2>
        )}
        <IconButton
          icon="settings"
          label={t('Now playing settings')}
          active={isSettingsView}
          onClick={() => setIsSettingsView((isOpen) => !isOpen)}
        />
      </div>

      {isSettingsView ? (
        <div className="now-playing-settings" ref={bodyRef}>
          <NowPlayingSettings accentColor={accentColor} />
        </div>
      ) : videoOnly ? (
        <div className="now-playing-body now-playing-body-video" ref={bodyRef}>
          {modeSwitch}
          <MusicVideoPlayer
            key={matchedVideo.fileName}
            className="is-full"
            variant="full"
            video={matchedVideo}
            poster={track.coverUrl}
          />
          {videoCaption}
        </div>
      ) : (
        <div className="now-playing-body" ref={bodyRef}>
          {showsMain && <div className="now-playing-main" ref={mainRef}>
            {modeSwitch}

            {videoInMain ? (
              <MusicVideoPlayer
                key={matchedVideo.fileName}
                variant="inline"
                video={matchedVideo}
                poster={getSongCoverUrl(track, 800)}
              />
            ) : (
              <img
                key={track.id}
                className="now-playing-cover"
                // The small cover, already loaded, shows until the large one arrives
                style={{ backgroundImage: `url("${track.coverUrl}")` }}
                src={getSongCoverUrl(track, 800)}
                alt={t('Cover of {name}', { name: track.album ?? track.title })}
              />
            )}

            {hasInfo && (
              <div className="now-playing-info">
                {elements.title && <h2 className="now-playing-title">{track.title}</h2>}
                {elements.artist &&
                  (track.artistId ? (
                    <Text>
                      <TextLink text={track.artist} to={`/artist/${track.artistId}`} onClick={closeNowPlaying} />
                    </Text>
                  ) : (
                    <Text text={track.artist} />
                  ))}
                {elements.album &&
                  (track.albumId ? (
                    <Text>
                      <TextLink text={track.album} to={`/album/${track.albumId}`} onClick={closeNowPlaying} />
                    </Text>
                  ) : (
                    <Text text={track.album} />
                  ))}
              </div>
            )}

            {!infoHidden && chips.length > 0 && (
              <ul className="now-playing-chips">
                {chips.map((chip) => (
                  <li key={chip} className="now-playing-chip">
                    {chip}
                  </li>
                ))}
              </ul>
            )}
          </div>}

          {activeSideView !== 'cover' && (
            <div className={`now-playing-side view-${activeSideView}`} ref={sideRef}>
              {renderSideView()}
            </div>
          )}
        </div>
      )}

      <div className="now-playing-views">
        {(matchedVideo && !isCompact ? [VIDEO_VIEW, ...views] : views).map((view) => (
          <IconButton
            key={view.id}
            icon={view.icon}
            label={view.label}
            shortcut={shortcutOf(view.id === 'lyrics' ? 'lyrics' : view.id === 'queue' ? 'queue' : view.id === 'video' ? 'video' : '')}
            active={!isSettingsView && (view.id === 'video' ? videoOnly : activeSideView === view.id)}
            onClick={() => selectView(view.id)}
          />
        ))}
      </div>
    </section>
  );
}

export default NowPlayingScreen;
