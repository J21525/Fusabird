// Runs the audio alignment off the main thread so the UI stays responsive.
import { alignSignals } from './dsp.js';

self.onmessage = ({ data }) => {
  const { id, song, songRate, video, videoRate } = data;
  try {
    self.postMessage({ id, result: alignSignals(song, songRate, video, videoRate) });
  } catch (error) {
    self.postMessage({ id, error: error?.message ?? String(error) });
  }
};
