import Text from '../Atoms/generalText.jsx';
import Button from '../Atoms/generalbutton.jsx';
import Toggle from '../Atoms/generalToggle.jsx';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import QuickPicker from '../Molecules/QuickPicker.jsx';
import { usePlayback } from '../../hooks/usePlayback.js';
import { formatTime } from '../../utils/formatTime.js';
import {
  EQ_BAND_LABELS,
  EQ_MAX_GAIN,
  EQ_MIN_GAIN,
  EQ_PRESETS,
  MAX_SPEED,
  MIN_SPEED,
  SLEEP_TIMER_MINUTES,
  SPEED_OPTIONS,
} from '../../config/audioOptions.js';
import '../Organisms/NowPlayingPanels.css';
import '../Organisms/PlaybackControlsView.css';

const speedOptions = SPEED_OPTIONS.map((speed) => ({ value: speed, label: `${speed}×` }));
const presetOptions = EQ_PRESETS.map(({ value, label }) => ({ value, label }));

// Playback controls: speed, 10-band equalizer and sleep timer.
function PlaybackControlsView() {
  const {
    playbackRate,
    setPlaybackRate,
    eqEnabled,
    eqPreset,
    eqGains,
    setEqEnabled,
    setEqGain,
    applyEqPreset,
    isSleepTimerActive,
    sleepAtTrackEnd,
    sleepRemainingMs,
    startSleepTimer,
    sleepAtEndOfTrack,
    cancelSleepTimer,
  } = usePlayback();

  return (
    <div className="np-panel">
      <div className="np-panel-header">
        <h3 className="np-panel-title">Playback controls</h3>
      </div>

      <section className="np-card">
        <h4 className="np-card-title">
          Speed
          <span className="playback-value">{playbackRate.toFixed(2)}×</span>
        </h4>
        <SegmentedControl
          label="Playback speed"
          options={speedOptions}
          value={playbackRate}
          onChange={setPlaybackRate}
        />
        <input
          className="np-range playback-speed-slider"
          type="range"
          min={MIN_SPEED}
          max={MAX_SPEED}
          step={0.05}
          value={playbackRate}
          aria-label="Speed (fine adjustment)"
          onChange={(event) => setPlaybackRate(Number(event.target.value))}
        />
        <Text text="Changes the speed without altering the pitch." />
      </section>

      <section className="np-card">
        <h4 className="np-card-title">
          Equalizer
          <Toggle checked={eqEnabled} onChange={setEqEnabled} label="Enable equalizer" />
        </h4>
        <QuickPicker
          compact
          label="Equalizer preset"
          options={eqPreset === 'custom' ? [...presetOptions, { value: 'custom', label: 'Custom' }] : presetOptions}
          value={eqPreset}
          onChange={applyEqPreset}
        />
        <div className={`eq-bands${eqEnabled ? '' : ' off'}`}>
          {eqGains.map((gain, index) => (
            <label key={EQ_BAND_LABELS[index]} className="eq-band">
              <span className="eq-band-gain">{gain > 0 ? `+${gain}` : gain}</span>
              <input
                className="eq-slider"
                type="range"
                min={EQ_MIN_GAIN}
                max={EQ_MAX_GAIN}
                step={1}
                value={gain}
                aria-label={`Band ${EQ_BAND_LABELS[index]} Hz`}
                onChange={(event) => setEqGain(index, Number(event.target.value))}
              />
              <span className="eq-band-label">{EQ_BAND_LABELS[index]}</span>
            </label>
          ))}
        </div>
        <Text text="Values in dB. Moving a band turns the equalizer on." />
      </section>

      <section className="np-card">
        <h4 className="np-card-title">
          Sleep timer
          {isSleepTimerActive && (
            <span className="playback-value">
              {sleepAtTrackEnd ? 'When the song ends' : formatTime(sleepRemainingMs / 1000)}
            </span>
          )}
        </h4>
        <div className="sleep-options">
          {SLEEP_TIMER_MINUTES.map((minutes) => (
            <Button
              key={minutes}
              text={`${minutes} min`}
              variant="secondary"
              onClick={() => startSleepTimer(minutes)}
            />
          ))}
          <Button text="End of song" variant="secondary" onClick={sleepAtEndOfTrack} />
        </div>
        {isSleepTimerActive && (
          <Button text="Cancel timer" icon="close" onClick={cancelSleepTimer} />
        )}
        <Text text="Playback pauses when the timer runs out." />
      </section>
    </div>
  );
}

export default PlaybackControlsView;
