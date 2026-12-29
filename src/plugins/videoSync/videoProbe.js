// Reads a video's duration and captures its thumbnail (one JPEG frame) without playing it.
// Faststart videos only need a few hundred KB.

const wait = (video, eventName) =>
  new Promise((resolve) => {
    video.addEventListener(eventName, resolve, { once: true });
  });

const brightnessOf = (context, width, height) => {
  const { data } = context.getImageData(0, 0, width, height);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 64) {
    sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    count += 1;
  }
  return sum / Math.max(1, count);
};

const toBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));

// Tries three moments and keeps the first that isn't almost black (or the brightest one)
const captureThumbnail = async (video, duration) => {
  const width = Math.min(640, video.videoWidth || 640);
  const height = Math.round((width * (video.videoHeight || 360)) / (video.videoWidth || 640));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });

  let best = null;
  for (const fraction of [0.25, 0.45, 0.6]) {
    const seeked = wait(video, 'seeked');
    video.currentTime = Math.max(0, Math.min(duration - 0.5, duration * fraction));
    await seeked;
    context.drawImage(video, 0, 0, width, height);
    const brightness = brightnessOf(context, width, height);
    if (!best || brightness > best.brightness) {
      best = { brightness, blob: await toBlob(canvas) };
    }
    if (brightness > 28) break;
  }
  return best?.blob ?? null;
};

export const probeVideo = (url, timeoutMs = 30_000) =>
  new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'metadata';
    video.playsInline = true;

    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
      callback(value);
    };
    const timer = setTimeout(() => finish(reject, new Error('Timed out')), timeoutMs);

    video.onerror = () => finish(reject, new Error("The browser couldn't read the video"));
    video.onloadedmetadata = async () => {
      try {
        const { duration } = video;
        const thumbnail = Number.isFinite(duration) && duration > 1 ? await captureThumbnail(video, duration) : null;
        finish(resolve, { duration: Number.isFinite(duration) ? duration : 0, thumbnail });
      } catch (error) {
        finish(reject, error);
      }
    };
    video.src = url;
  });
