import { formatDuration } from './statsAggregation.js';
import { locale, t } from '../i18n/index.js';

const loadImage = (src) =>
  new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null); // the summary is still useful without the drawing
    image.src = src;
  });

// Renders the Wrapped summary as a portrait image (1080×1920) and downloads it.
// Text, gradients and our own drawing only: without covers, the canvas is never tainted by cross-origin images.
export const downloadWrappedImage = async ({ name, periodLabel, summary, persona }) => {
  const character = await loadImage(`/images/fusa-${persona.drawing}.svg`);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, 1080, 1920);
  gradient.addColorStop(0, '#0f2070');
  gradient.addColorStop(0.5, '#1b34c9');
  gradient.addColorStop(1, '#2a4bff');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1080, 1920);

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(60, 300, 960, 1440);

  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 64px ${font}`;
  ctx.fillText(t('My Wrapped'), 80, 160);
  ctx.font = `500 38px ${font}`;
  ctx.fillText(`${name} · ${periodLabel}`, 80, 220);

  let y = 380;
  const section = (title, lines) => {
    ctx.font = `700 34px ${font}`;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(title.toUpperCase(), 110, y);
    y += 56;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 46px ${font}`;
    lines.slice(0, 5).forEach((line, index) => {
      const text = `${index + 1}. ${line}`;
      ctx.fillText(text.length > 34 ? `${text.slice(0, 33)}…` : text, 110, y);
      y += 54;
    });
    y += 28;
  };

  section(t('Artists'), summary.topArtists.map((artist) => artist.name));
  section(t('Songs'), summary.topSongs.map((song) => song.title));
  section(t('Genres'), summary.topGenres.map((genre) => genre.name));

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 110px ${font}`;
  ctx.fillText(summary.minutes.toLocaleString(locale), 110, 1560);
  ctx.font = `500 40px ${font}`;
  ctx.fillText(`${t('minutes')} · ${formatDuration(summary.minutes)}`, 110, 1620);
  ctx.font = `600 44px ${font}`;
  ctx.fillText(persona.name, 110, 1700);
  if (character) {
    // The bird is blue too, so it goes over a light circle
    ctx.fillStyle = '#dfe5ff';
    ctx.beginPath();
    ctx.arc(825, 1560, 160, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(character, 700, 1445, 240, 229);
  }

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'fusabird-wrapped.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
};
