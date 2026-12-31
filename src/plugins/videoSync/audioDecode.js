// Audio download and decoding in the browser (Web Audio API).

import { mark } from '../../i18n/index.js';

// Downloads a file reporting progress. Progress is indeterminate when the size is unknown.
export const fetchBytes = async (url, { signal, onProgress } = {}) => {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(mark("The file couldn't be downloaded."));
  const total = Number(response.headers.get('Content-Length')) || 0;
  if (!response.body?.getReader) return response.arrayBuffer();

  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    if (total && onProgress) onProgress(received / total);
  }
  const bytes = new Uint8Array(received);
  let position = 0;
  chunks.forEach((chunk) => {
    bytes.set(chunk, position);
    position += chunk.length;
  });
  return bytes.buffer;
};

// Decodes a file's audio (song or .mp4 video) to mono at 22,050 Hz, which is all the comparison needs
export const decodeToMono = async (bytes) => {
  const Context = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Context) throw new Error(mark("This browser can't analyze audio."));
  const buffer = await new Context(1, 1, 22050).decodeAudioData(bytes);

  const mono = new Float32Array(buffer.length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < mono.length; i += 1) mono[i] += data[i] / buffer.numberOfChannels;
  }
  return { data: mono, rate: buffer.sampleRate, duration: buffer.duration };
};
