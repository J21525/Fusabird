import { shortcutOf } from '../../config/shortcuts.js';
import IconButton from '../Atoms/generalIconButton.jsx';
import Slider from '../Atoms/generalSlider.jsx';
import { t } from '../../i18n/index.js';
import '../Molecules/VolumeControl.css';

// The volume panel opens upward on hover or keyboard focus.
// Clicking the icon toggles mute; the mouse wheel adjusts the volume.
function VolumeControl({ volume, isMuted, onVolumeChange, onToggleMute }) {
  const displayVolume = isMuted ? 0 : volume;
  const icon =
    displayVolume === 0 ? 'volume-mute' : displayVolume < 0.5 ? 'volume-low' : 'volume-high';
  const percentage = Math.round(displayVolume * 100);

  const handleWheel = (event) => {
    const delta = event.deltaY < 0 ? 0.05 : -0.05;
    onVolumeChange(Math.min(1, Math.max(0, Number((displayVolume + delta).toFixed(2)))));
  };

  return (
    <div className="volume-control" onWheel={handleWheel}>
      <div className="volume-popover">
        <span className="volume-percentage">{percentage}%</span>
        <div className="volume-slider-box">
          <Slider
            orientation="vertical"
            value={displayVolume}
            min={0}
            max={1}
            step={0.01}
            label={t('Volume')}
            valueText={`${percentage}%`}
            onChange={onVolumeChange}
          />
        </div>
      </div>
      <IconButton
        icon={icon}
        label={isMuted ? t('Unmute') : t('Mute')}
        shortcut={shortcutOf('mute')}
        onClick={onToggleMute}
      />
    </div>
  );
}

export default VolumeControl;
