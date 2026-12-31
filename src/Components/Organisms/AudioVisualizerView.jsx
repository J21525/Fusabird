import { useEffect, useRef, useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import QuickPicker from '../Molecules/QuickPicker.jsx';
import { usePlayback } from '../../hooks/usePlayback.js';
import { useSettings } from '../../hooks/useSettings.js';
import { VISUALIZER_OPTIONS } from '../../config/nowPlayingOptions.js';
import { VISUALIZER_DRAWERS } from '../../utils/visualizerDrawers.js';
import { t } from '../../i18n/index.js';
import '../Organisms/NowPlayingPanels.css';
import '../Organisms/AudioVisualizerView.css';

// Live audio visualizer (Web Audio API). The selected style is remembered.
function AudioVisualizerView({ color }) {
  const { getAnalyser, isPlaying } = usePlayback();
  const { settings, updateNowPlaying } = useSettings();
  const type = settings.nowPlaying.visualizer;

  const canvasRef = useRef(null);
  const [noSignal, setNoSignal] = useState(false);

  // Kept in refs so the draw loop doesn't restart on every playback tick.
  const getAnalyserRef = useRef(getAnalyser);
  const isPlayingRef = useRef(isPlaying);
  useEffect(() => {
    getAnalyserRef.current = getAnalyser;
    isPlayingRef.current = isPlaying;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    // Resolved inside the effect: the first call builds the audio graph
    const analyser = getAnalyserRef.current();
    if (!analyser) {
      const frame = requestAnimationFrame(() => setNoSignal(true));
      return () => cancelAnimationFrame(frame);
    }

    const context = canvas.getContext('2d');
    const freq = new Uint8Array(analyser.frequencyBinCount);
    const wave = new Uint8Array(analyser.fftSize);
    const draw = VISUALIZER_DRAWERS[type] ?? VISUALIZER_DRAWERS.bars;

    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = canvas.clientWidth * ratio;
      canvas.height = canvas.clientHeight * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    let frame = 0;
    let silentFrames = 0;
    let reportedSilence = false;

    const render = (time) => {
      analyser.getByteFrequencyData(freq);
      analyser.getByteTimeDomainData(wave);
      context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
      draw(context, canvas.clientWidth, canvas.clientHeight, { freq, wave, time }, color);

      // Music is playing but the analyser reads silence, e.g. a cross-origin audio server without CORS,
      // where the browser feeds Web Audio zeros. Let the user know.
      if (isPlayingRef.current) {
        let peak = 0;
        for (let i = 0; i < freq.length; i += 8) peak = Math.max(peak, freq[i]);
        if (peak === 0) {
          silentFrames += 1;
          if (silentFrames > 180 && !reportedSilence) {
            reportedSilence = true;
            setNoSignal(true);
          }
        } else {
          silentFrames = 0;
          if (reportedSilence) {
            reportedSilence = false;
            setNoSignal(false);
          }
        }
      }
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [type, color]);

  return (
    <div className="np-panel visualizer-panel">
      <div className="np-panel-header">
        <h3 className="np-panel-title">{t('Visualizer')}</h3>
      </div>

      <QuickPicker
        label={t('Visualizer style')}
        options={VISUALIZER_OPTIONS}
        value={type}
        onChange={(value) => updateNowPlaying('visualizer', value)}
      />

      <div className="visualizer-stage">
        <canvas ref={canvasRef} className="visualizer-canvas" aria-label={t('Audio visualizer')} />
        {noSignal && (
          <Text text={t('No audio signal detected. If you can hear the music, the server may not allow it to be analyzed.')} />
        )}
      </div>
    </div>
  );
}

export default AudioVisualizerView;
