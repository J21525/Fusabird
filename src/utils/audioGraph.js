// Web Audio graph:
//   <audio> → 10 filters (equalizer) → analyser (visualizer) → output
//
// Once an <audio> element is connected, all of its sound goes through this graph. That's why it is only created
// when the equalizer or visualizer is used, and why the context is always resumed: a suspended one mutes the audio.
import { EQ_BANDS } from '../config/audioOptions.js';

let sharedContext = null;
const graphs = new WeakMap(); // an <audio> element can only be connected once

// Returns the existing graph for that <audio>, without creating it
export const peekAudioGraph = (element) => (element ? (graphs.get(element) ?? null) : null);

export const getAudioGraph = (element) => {
  if (!element) return null;
  const existing = graphs.get(element);
  if (existing) return existing;

  const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioContextClass) return null;

  try {
    sharedContext ??= new AudioContextClass();
    const source = sharedContext.createMediaElementSource(element);

    const filters = EQ_BANDS.map((frequency) => {
      const filter = sharedContext.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = frequency;
      filter.Q.value = 1.1;
      filter.gain.value = 0;
      return filter;
    });

    const analyser = sharedContext.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.82;

    [source, ...filters, analyser, sharedContext.destination].reduce((from, to) => {
      from.connect(to);
      return to;
    });

    const graph = { context: sharedContext, filters, analyser };
    graphs.set(element, graph);
    return graph;
  } catch (error) {
    console.error('Could not create audio graph', error);
    return null;
  }
};

export const setEqualizerGains = (graph, gains) => {
  graph.filters.forEach((filter, index) => {
    filter.gain.value = gains[index] ?? 0;
  });
};

export const resumeAudioGraph = (graph) => {
  if (graph?.context.state === 'suspended') graph.context.resume().catch(() => {});
};
