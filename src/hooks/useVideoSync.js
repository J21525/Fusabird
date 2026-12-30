import { useEffect } from 'react';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const isBuffered = (video, time) => {
  for (let i = 0; i < video.buffered.length; i += 1) {
    if (time >= video.buffered.start(i) && time + 1 <= video.buffered.end(i)) return true;
  }
  return false;
};
const GIVE_UP_AFTER_MS = 12_000;
const TICK_MS = 120;
const SEEK_DRIFT = 1; // seconds; anything smaller is corrected with the playback rate
const START_DRIFT = 0.2; // the same when the video appears, if that part is already downloaded
const MAX_NUDGE = 0.2;
const MAX_LEAD = 4;
const BUSY_RESEEK_MS = 10_000;
// The video can't keep up when it spends more than this much of the window loading
const STALL_WINDOW_MS = 45_000;
const STALL_LIMIT_MS = 25_000;
const FIRST_SEEK_COST = 0.3;
// Seconds a seek takes in each file on this connection, learned from the previous ones: a large file needs more
const seekCosts = new Map();

// Keeps a muted <video> in sync with the song's <audio>. The audio is the master clock:
//   videoTime = offset + audioTime × rate
// - large drift (> 1 s, e.g. after seeking): seek to where the audio will be once the video has loaded. Aiming at where
//   the audio is now would leave the video behind again, and it would keep seeking without ever playing. If it loads
//   sooner than expected, it holds the frame until the audio arrives
// - small drift: nudge the playback rate, with no visible jumps
// - video shorter than the audio: loop it, or hold the last frame
// - negative offset: hold the first frame until the video is due to start
// Optional waits for slow connections:
// - audioWaitsVideo: pause the audio while the video loads (12 s at most, then carry on without it)
// - videoWaitsAudio: hold the video while the audio loads
// onStarved is called when the video spends most of the time loading, so the connection can't keep up with it. Loading
// after a seek is normal and isn't enough to trigger it.
// `element` is only needed when the <video> of the ref can be replaced by another one.
// Checked about 8 times per second rather than on every frame; the browser renders the video on its own.
export const useVideoSync = (
  videoRef,
  { enabled, element, getAudio, offset, rate, loop, audioWaitsVideo, videoWaitsAudio, onHoldChange, onStarved },
) => {
  useEffect(() => {
    const video = videoRef.current;
    if (!enabled || !video) return undefined;

    let heldAudio = false;
    let holdSince = 0;
    let gaveUp = false;
    let lastSeekAt = 0;
    let measuring = false;
    let aligning = false; // after a seek, until the audio reaches the video
    let starting = true;
    let lastAudioTime = null;
    let lastTickAt = Date.now();
    let stalls = []; // [time, ms] spent loading

    const getSeekCost = () => seekCosts.get(video.src) ?? FIRST_SEEK_COST;

    const setHeld = (value) => {
      if (heldAudio === value) return;
      heldAudio = value;
      onHoldChange?.(value);
    };

    const releaseAudio = () => {
      if (!heldAudio) return;
      setHeld(false);
      getAudio()?.play().catch(() => {});
    };

    const tick = () => {
      const audio = getAudio();
      if (!audio) return;
      const now = Date.now();
      const elapsed = Math.min(now - lastTickAt, 1000); // background tabs and sleep don't count as loading
      lastTickAt = now;

      // 1) Audio waiting for the video
      const videoReady = video.readyState >= 3;
      if (audioWaitsVideo && !gaveUp) {
        if (!videoReady && !audio.paused && !heldAudio) {
          audio.pause();
          holdSince = Date.now();
          setHeld(true);
        } else if (heldAudio && videoReady) {
          releaseAudio();
        } else if (heldAudio && Date.now() - holdSince > GIVE_UP_AFTER_MS) {
          gaveUp = true;
          releaseAudio();
        }
      }

      // 2) Connection that can't keep up
      if (!videoReady && (!audio.paused || heldAudio) && !document.hidden) stalls.push([now, elapsed]);
      stalls = stalls.filter(([time]) => now - time < STALL_WINDOW_MS);
      if (stalls.reduce((sum, [, ms]) => sum + ms, 0) > STALL_LIMIT_MS) {
        stalls = [];
        onStarved?.();
        return;
      }

      // 3) Sync
      const audioJumped = lastAudioTime !== null && Math.abs(audio.currentTime - lastAudioTime) > 1.5;
      lastAudioTime = audio.currentTime;
      if (video.readyState < 1) return;
      const raw = offset + audio.currentTime * rate;
      const length = video.duration;
      let target = raw;
      let finished = false;

      if (Number.isFinite(length) && length > 0) {
        if (loop) target = ((raw % length) + length) % length;
        else if (raw >= length) {
          target = Math.max(0, length - 0.05);
          finished = true;
        }
      }
      const notStarted = raw < 0;
      if (notStarted) target = 0;

      const audioStalled = videoWaitsAudio && !audio.paused && audio.readyState < 3;
      const shouldPlay = !audio.paused && !finished && !notStarted && !audioStalled;
      const drift = video.currentTime - target;

      // Seeking is expensive (the browser requests another chunk of the file). While the video is loading or seeking,
      // only a jump in the audio justifies another one; otherwise loading keeps restarting and it never gets going.
      const videoBusy = video.seeking || video.readyState < 3;
      if (measuring && !videoBusy) {
        measuring = false;
        const cost = (now - lastSeekAt) / 1000;
        // Arriving late means seeking again, and arriving early only means waiting on a frame
        seekCosts.set(video.src, clamp(cost > getSeekCost() ? cost : (getSeekCost() + cost) / 2, 0.05, MAX_LEAD));
      }
      if (aligning && !videoBusy && (drift <= 0.05 || drift > MAX_LEAD + 1)) aligning = false;
      const isAhead = aligning && drift > 0.05;
      const maxDrift = starting && isBuffered(video, target) ? START_DRIFT : SEEK_DRIFT;
      if (shouldPlay && !videoBusy) starting = false;
      const needsSeek = Math.abs(drift) > (shouldPlay ? maxDrift : 0.1) && !(isAhead && shouldPlay && !audioJumped);
      const wait = videoBusy ? BUSY_RESEEK_MS : 700;
      if (needsSeek && (audioJumped || now - lastSeekAt > wait)) {
        const buffered = isBuffered(video, target);
        const lead = shouldPlay ? (buffered ? 0.2 : getSeekCost() * 1.2 + 0.1) * rate * (audio.playbackRate || 1) : 0;
        video.currentTime = Number.isFinite(length) && length > 0 ? Math.min(target + lead, Math.max(target, length - 0.05)) : target + lead;
        lastSeekAt = now;
        measuring = shouldPlay && !buffered;
        aligning = shouldPlay;
      } else if (shouldPlay && isAhead) {
        if (!video.paused) video.pause();
      } else if (shouldPlay) {
        const correction = Math.abs(drift) <= SEEK_DRIFT ? clamp(drift * 0.4, -MAX_NUDGE, MAX_NUDGE) : 0;
        const nextRate = clamp((audio.playbackRate || 1) * rate * (1 - correction), 0.25, 4);
        if (Math.abs(video.playbackRate - nextRate) > 0.01) video.playbackRate = nextRate;
        if (video.paused) video.play().catch(() => {});
      } else if (!video.paused) {
        video.pause();
      }
    };

    // Another file, such as another quality: what was measured with the previous one would delay the first seek
    const handleNewFile = () => {
      lastSeekAt = 0;
      measuring = false;
      aligning = false;
      gaveUp = false;
      stalls = [];
    };

    const timer = setInterval(tick, TICK_MS);
    video.addEventListener('emptied', handleNewFile);
    video.addEventListener('loadedmetadata', tick); // seeks before the browser downloads the start of the file
    tick();
    return () => {
      clearInterval(timer);
      video.removeEventListener('emptied', handleNewFile);
      video.removeEventListener('loadedmetadata', tick);
      releaseAudio(); // if the video goes away, don't leave the audio waiting
    };
  }, [videoRef, element, enabled, getAudio, offset, rate, loop, audioWaitsVideo, videoWaitsAudio, onHoldChange, onStarved]);
};
