import { useEffect, useState } from 'react';

// Dominant vivid color of a cover, used as the accent color.
// Only computed when `enabled` is true. Returns null if the image can't be read.
const rgbToHsl = (r, g, b) => {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const lightness = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return [0, 0, lightness];
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  let hue;
  if (max === rn) hue = ((gn - bn) / delta) % 6;
  else if (max === gn) hue = (bn - rn) / delta + 2;
  else hue = (rn - gn) / delta + 4;
  return [(hue * 60 + 360) % 360, saturation, lightness];
};

const SAMPLE_SIZE = 24;

export const useCoverColor = (url, enabled) => {
  const [result, setResult] = useState({ url: null, color: null });

  useEffect(() => {
    if (!enabled || !url) return undefined;
    let cancelled = false;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = SAMPLE_SIZE;
        canvas.height = SAMPLE_SIZE;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        const { data } = context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);

        // Saturated, mid-brightness pixels weigh more, which filters out grays and blacks
        let red = 0;
        let green = 0;
        let blue = 0;
        let total = 0;
        for (let i = 0; i < data.length; i += 4) {
          const [, saturation, lightness] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
          const weight = 0.05 + saturation * (1 - Math.abs(2 * lightness - 1));
          red += data[i] * weight;
          green += data[i + 1] * weight;
          blue += data[i + 2] * weight;
          total += weight;
        }
        const [hue, saturation] = rgbToHsl(red / total, green / total, blue / total);
        // Lightened so it stays legible on the dark screen
        const color = `hsl(${Math.round(hue)} ${Math.round(Math.max(saturation, 0.5) * 100)}% 72%)`;
        if (!cancelled) setResult({ url, color });
      } catch {
        // Cross-origin image without CORS: fall back to the default color
      }
    };
    image.src = url;
    return () => {
      cancelled = true;
    };
  }, [url, enabled]);

  // Only valid for this cover, so the previous song's color never leaks through
  return enabled && result.url === url ? result.color : null;
};
