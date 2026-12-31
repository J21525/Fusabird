import { useState } from 'react';
import Slider from '../Atoms/generalSlider.jsx';
import { formatTime } from '../../utils/formatTime.js';
import { t } from '../../i18n/index.js';
import '../Molecules/ProgressBar.css';

// Elapsed time, seek bar and duration. Dragging only moves the thumb; the seek happens on release.
function ProgressBar({ currentTime, duration, onSeek, buffered = [], isBuffering = false }) {
  const [dragValue, setDragValue] = useState(null);
  const shownTime = dragValue ?? currentTime;

  return (
    <div className="progress-bar">
      <span className="progress-time">{formatTime(shownTime)}</span>
      <Slider
        value={Math.min(shownTime, duration || 0)}
        min={0}
        max={duration || 0}
        step={1}
        label={t('Song progress')}
        valueText={`${formatTime(shownTime)} of ${formatTime(duration)}`}
        onChange={setDragValue}
        onCommit={(value) => {
          onSeek(value);
          setDragValue(null);
        }}
        disabled={!duration}
        buffered={buffered}
        isBuffering={isBuffering}
      />
      <span className="progress-time">{formatTime(duration)}</span>
    </div>
  );
}

export default ProgressBar;
