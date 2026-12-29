import { useEffect } from 'react';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const GIVE_UP_AFTER_MS = 12_000;
const TICK_MS = 120;

// Keeps a muted <video> in sync with the song's <audio>. The audio is the master clock:
//   videoTime = offset + audioTime × rate
// - large drift (> 0.3 s, e.g. after seeking): seek straight to the target
// - small drift: nudge the playback rate, with no visible jumps
// - video shorter than the audio: loop it, or hold the last frame
// - negative offset: hold the first frame until the video is due to start
// Optional waits for slow connections:
// - audioWaitsVideo: pause the audio while the video loads (12 s at most, then carry on without it)
// - videoWaitsAudio: hold the video while the audio loads
// Checked about 8 times per second rather than on every frame; the browser renders the video on its own.
export const useVideoSync = (
  videoRef,
  { enabled, getAudio, offset, rate, loop, audioWaitsVideo, videoWaitsAudio, onHoldChange },
) => {
  useEffect(() => {
    const video = videoRef.current;
    if (!enabled || !video) return undefined;

    let heldAudio = false;
    let holdSince = 0;
    let gaveUp = false;
    let lastSeekAt = 0;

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

      // 2) Sync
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

      // Seeking is expensive (the browser requests another chunk of the file). If the video is still loading or already
      // seeking, wait longer before seeking again; otherwise loading keeps restarting and the video never gets going.
      const videoBusy = video.seeking || video.readyState < 3;
      const now = Date.now();
      const needsSeek = Math.abs(drift) > 0.3 || ((finished || notStarted) && Math.abs(drift) > 0.1);
      if (needsSeek && now - lastSeekAt > (videoBusy ? 4000 : 700)) {
        video.currentTime = target;
        lastSeekAt = now;
      }
      if (shouldPlay) {
        const correction = Math.abs(drift) <= 0.3 ? clamp(drift * 0.3, -0.08, 0.08) : 0;
        const nextRate = clamp((audio.playbackRate || 1) * rate * (1 - correction), 0.25, 4);
        if (Math.abs(video.playbackRate - nextRate) > 0.01) video.playbackRate = nextRate;
        if (video.paused) video.play().catch(() => {});
      } else if (!video.paused) {
        video.pause();
      }
    };

    const timer = setInterval(tick, TICK_MS);
    tick();
    return () => {
      clearInterval(timer);
      releaseAudio(); // if the video goes away, don't leave the audio waiting
    };
  }, [videoRef, enabled, getAudio, offset, rate, loop, audioWaitsVideo, videoWaitsAudio, onHoldChange]);
};
