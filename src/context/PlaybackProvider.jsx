import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlaybackContext } from './PlaybackContext.js';
import { usePlayer } from '../hooks/usePlayer.js';
import { useSettings } from '../hooks/useSettings.js';
import { getRandomSongs, scrobbleSong } from '../services/musicService';
import { getStreamUrl } from '../services/navidromeClient';
import { mapSongToTrack } from '../utils/mappers.js';
import { getTranscodeRule } from '../config/transcodingOptions.js';
import { recordPlay } from '../utils/listeningHistory.js';
import { DEFAULT_AUDIO_PREFS, EQ_PRESETS } from '../config/audioOptions.js';
import { readAudioPrefs, saveAudioPrefs } from '../utils/audioPrefs.js';
import {
  getAudioGraph,
  peekAudioGraph,
  resumeAudioGraph,
  setEqualizerGains,
} from '../utils/audioGraph.js';

// Audio engine. It lives here rather than in the player bar so the bar, the now-playing screen and the panels
// share the same <audio> element, clock and volume.
// While transcoding, the browser may report Infinity or NaN as the duration. Only finite values are accepted;
// otherwise the track's known duration is used.
const toFiniteDuration = (value) => (Number.isFinite(value) && value > 0 ? value : 0);

// Ranges already downloaded by the browser, in seconds: [{ start, end }, ...]
const readBufferedRanges = (audio) => {
  const ranges = [];
  for (let index = 0; index < audio.buffered.length; index += 1) {
    ranges.push({ start: audio.buffered.start(index), end: audio.buffered.end(index) });
  }
  return ranges;
};

const areRangesEqual = (first, second) =>
  first.length === second.length &&
  first.every((range, index) => Math.abs(range.end - second[index].end) < 0.25 && Math.abs(range.start - second[index].start) < 0.25);

function PlaybackProvider({ children }) {
  const {
    currentTrack: track,
    queue,
    currentIndex,
    repeatMode,
    playNext,
    playPrevious,
    appendAndAdvance,
  } = usePlayer();
  const { settings } = useSettings();

  const audioRef = useRef(null);
  const scrobbledTrackIdRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  // Buffering state: downloaded ranges and whether playback is waiting for data
  const [bufferedRanges, setBufferedRanges] = useState([]);
  const [isBuffering, setIsBuffering] = useState(false);

  // Speed and equalizer (persisted between sessions)
  const [audioPrefs, setAudioPrefs] = useState(readAudioPrefs);
  // Sleep timer: at a given time, or when the current song ends
  const [sleepEndsAt, setSleepEndsAt] = useState(null);
  const [sleepRemainingMs, setSleepRemainingMs] = useState(0);
  const [sleepAtTrackEnd, setSleepAtTrackEnd] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = isMuted;
  }, [volume, isMuted, track]);

  useEffect(() => {
    saveAudioPrefs(audioPrefs);
  }, [audioPrefs]);

  // Also set as the default rate, because the browser resets playbackRate whenever src changes.
  const trackKey = track?.id;
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.defaultPlaybackRate = audioPrefs.playbackRate;
    audio.playbackRate = audioPrefs.playbackRate;
    audio.preservesPitch = true;
  }, [audioPrefs.playbackRate, trackKey]);

  // If the audio graph already exists, apply the gains (or zero them when the EQ is off)
  useEffect(() => {
    const graph = peekAudioGraph(audioRef.current);
    if (graph) setEqualizerGains(graph, audioPrefs.eqEnabled ? audioPrefs.eqGains : DEFAULT_AUDIO_PREFS.eqGains);
  }, [audioPrefs.eqEnabled, audioPrefs.eqGains, trackKey]);

  // Timed sleep: pause when the time comes and keep the remaining time updated
  useEffect(() => {
    if (!sleepEndsAt) return undefined;
    const stopTimeout = setTimeout(() => {
      audioRef.current?.pause();
      setSleepEndsAt(null);
      setSleepRemainingMs(0);
    }, Math.max(0, sleepEndsAt - Date.now()));
    const tick = setInterval(() => setSleepRemainingMs(Math.max(0, sleepEndsAt - Date.now())), 1000);
    return () => {
      clearTimeout(stopTimeout);
      clearInterval(tick);
    };
  }, [sleepEndsAt]);

  const seekTo = (seconds) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = seconds;
    setCurrentTime(seconds);
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  };

  const stop = () => {
    audioRef.current?.pause();
    seekTo(0);
  };

  // Past the first 3 seconds, "previous" restarts the song
  const previous = () => {
    if (audioRef.current && audioRef.current.currentTime > 3) seekTo(0);
    else playPrevious();
  };

  const changeVolume = (value) => {
    setVolume(value);
    if (value > 0) setIsMuted(false);
  };

  const toggleMute = () => setIsMuted((muted) => !muted);

  // Creates the audio graph for the equalizer and visualizer if needed.
  // Must run from a user gesture, which is what allows the audio context to start.
  const ensureAudioGraph = () => {
    const graph = getAudioGraph(audioRef.current);
    if (!graph) return null;
    resumeAudioGraph(graph);
    setEqualizerGains(graph, audioPrefs.eqEnabled ? audioPrefs.eqGains : DEFAULT_AUDIO_PREFS.eqGains);
    return graph;
  };

  const getAnalyser = () => ensureAudioGraph()?.analyser ?? null;

  const setPlaybackRate = (rate) => setAudioPrefs((current) => ({ ...current, playbackRate: rate }));

  const setEqEnabled = (enabled) => {
    if (enabled) ensureAudioGraph();
    setAudioPrefs((current) => ({ ...current, eqEnabled: enabled }));
  };

  // Moving a band by hand turns the equalizer on and marks the preset as "custom"
  const setEqGain = (bandIndex, gain) => {
    ensureAudioGraph();
    setAudioPrefs((current) => ({
      ...current,
      eqEnabled: true,
      eqPreset: 'custom',
      eqGains: current.eqGains.map((value, index) => (index === bandIndex ? gain : value)),
    }));
  };

  const applyEqPreset = (presetValue) => {
    const preset = EQ_PRESETS.find((option) => option.value === presetValue);
    if (!preset) return;
    ensureAudioGraph();
    setAudioPrefs((current) => ({
      ...current,
      eqEnabled: preset.value !== 'flat' || current.eqEnabled,
      eqPreset: preset.value,
      eqGains: preset.gains,
    }));
  };

  const startSleepTimer = (minutes) => {
    setSleepAtTrackEnd(false);
    setSleepRemainingMs(minutes * 60_000);
    setSleepEndsAt(Date.now() + minutes * 60_000);
  };

  const sleepAtEndOfTrack = () => {
    setSleepEndsAt(null);
    setSleepRemainingMs(0);
    setSleepAtTrackEnd(true);
  };

  const cancelSleepTimer = () => {
    setSleepEndsAt(null);
    setSleepRemainingMs(0);
    setSleepAtTrackEnd(false);
  };

  const handleEnded = () => {
    // Sleep at end of track: don't advance
    if (sleepAtTrackEnd) {
      setSleepAtTrackEnd(false);
      return;
    }

    const shouldRestart = repeatMode === 'one' || (repeatMode === 'all' && queue.length === 1);
    if (shouldRestart) {
      seekTo(0);
      audioRef.current?.play().catch(() => {});
      return;
    }

    const isLastTrack = currentIndex >= queue.length - 1;
    if (isLastTrack && repeatMode === 'off' && settings.autoQueue) {
      // Autoplay: when the queue ends, continue with random songs from the library
      getRandomSongs(20)
        .then((songs) => appendAndAdvance(songs.map(mapSongToTrack)))
        .catch((error) => console.error('Could not extend queue', error));
      return;
    }
    playNext();
  };

  // `track` is null until something is played, so its fields are read safely here.
  // Reading `track.id` straight from a handler crashes the app under React Compiler, which evaluates those
  // properties during render even when there is no song.
  const trackId = track?.id;
  const trackDuration = track?.duration ?? 0;
  const trackSuffix = track?.suffix;

  // Stable reference, so consumers such as the synced video can read the audio clock without restarting
  const getAudioElement = useCallback(() => audioRef.current, []);

  // The URL is resolved once per track: changing the transcoding settings affects the next song
  // without interrupting the current one.
  const transcodingRef = useRef(settings.transcoding);
  useEffect(() => {
    transcodingRef.current = settings.transcoding;
  }, [settings.transcoding]);
  const streamUrl = useMemo(
    () => (trackId ? getStreamUrl(trackId, getTranscodeRule(transcodingRef.current, trackSuffix)) : ''),
    [trackId, trackSuffix],
  );

  // Only update state when the ranges actually changed, to avoid needless re-renders
  const syncBuffered = (audio) => {
    const next = readBufferedRanges(audio);
    setBufferedRanges((current) => (areRangesEqual(current, next) ? current : next));
  };

  const handleTimeUpdate = (event) => {
    const audio = event.currentTarget;
    setCurrentTime(audio.currentTime);
    if (!trackId) return;

    // Counts as a play at the halfway point (4 minutes at most)
    const threshold = Math.min((toFiniteDuration(audio.duration) || trackDuration) / 2, 240);
    const alreadyCounted = scrobbledTrackIdRef.current === trackId;
    if (!alreadyCounted && threshold > 0 && audio.currentTime >= threshold) {
      scrobbledTrackIdRef.current = trackId;
      scrobbleSong(trackId);
      recordPlay(track); // the local history feeds the date-based Wrapped
    }
  };

  // System media controls (media keys, lock screen)
  const trackTitle = track?.title;
  const trackArtist = track?.artist;
  const trackAlbum = track?.album;
  const trackCover = track?.coverUrl;
  useEffect(() => {
    if (!('mediaSession' in navigator) || !trackId) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: trackTitle ?? '',
      artist: trackArtist ?? '',
      album: trackAlbum ?? '',
      artwork: trackCover ? [{ src: trackCover, sizes: '300x300' }] : [],
    });
  }, [trackId, trackTitle, trackArtist, trackAlbum, trackCover]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return undefined;
    const audioPlay = () => audioRef.current?.play().catch(() => {});
    const audioPause = () => audioRef.current?.pause();
    navigator.mediaSession.setActionHandler('play', audioPlay);
    navigator.mediaSession.setActionHandler('pause', audioPause);
    navigator.mediaSession.setActionHandler('previoustrack', previous);
    navigator.mediaSession.setActionHandler('nexttrack', playNext);
    return () => {
      ['play', 'pause', 'previoustrack', 'nexttrack'].forEach((action) =>
        navigator.mediaSession.setActionHandler(action, null),
      );
    };
  });

  const value = {
    isPlaying,
    currentTime,
    duration: duration || trackDuration,
    bufferedRanges,
    isBuffering,
    getAudioElement,
    volume,
    isMuted,
    seekTo,
    togglePlay,
    stop,
    previous,
    changeVolume,
    toggleMute,
    playbackRate: audioPrefs.playbackRate,
    setPlaybackRate,
    eqEnabled: audioPrefs.eqEnabled,
    eqPreset: audioPrefs.eqPreset,
    eqGains: audioPrefs.eqGains,
    setEqEnabled,
    setEqGain,
    applyEqPreset,
    getAnalyser,
    isSleepTimerActive: sleepEndsAt !== null || sleepAtTrackEnd,
    sleepAtTrackEnd,
    sleepRemainingMs,
    startSleepTimer,
    sleepAtEndOfTrack,
    cancelSleepTimer,
  };

  return (
    <PlaybackContext.Provider value={value}>
      {track && (
        <audio
          ref={audioRef}
          src={streamUrl}
          autoPlay
          // "auto": the browser requests the file in ranges and keeps downloading ahead of playback.
          preload="auto"
          onPlay={() => {
            setIsPlaying(true);
            // Rebuild the graph if the equalizer was left on in a previous session
            if (audioPrefs.eqEnabled) ensureAudioGraph();
            else resumeAudioGraph(peekAudioGraph(audioRef.current));
          }}
          onPause={() => setIsPlaying(false)}
          onEmptied={() => {
            setCurrentTime(0);
            setDuration(0);
            setBufferedRanges([]);
            setIsBuffering(false);
          }}
          onProgress={(event) => syncBuffered(event.currentTarget)}
          onLoadStart={() => setIsBuffering(true)}
          onWaiting={() => setIsBuffering(true)}
          onStalled={(event) => {
            if (!event.currentTarget.paused) setIsBuffering(true);
          }}
          onCanPlay={(event) => {
            setIsBuffering(false);
            syncBuffered(event.currentTarget);
          }}
          onPlaying={() => setIsBuffering(false)}
          onSeeked={(event) => syncBuffered(event.currentTarget)}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={(event) => {
            setDuration(toFiniteDuration(event.currentTarget.duration));
            syncBuffered(event.currentTarget);
          }}
          onDurationChange={(event) => setDuration(toFiniteDuration(event.currentTarget.duration))}
          onEnded={handleEnded}
          onError={(event) => {
            const audioElement = event.currentTarget;
            console.log('[audio] error', audioElement.error?.code, audioElement.error?.message);
          }}
        />
      )}
      {children}
    </PlaybackContext.Provider>
  );
}

export default PlaybackProvider;
