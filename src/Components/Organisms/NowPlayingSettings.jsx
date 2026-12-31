import Button from '../Atoms/generalbutton.jsx';
import NowPlayingOptions from './NowPlayingOptions.jsx';
import { useSettings } from '../../hooks/useSettings.js';
import { t } from '../../i18n/index.js';
import '../Organisms/NowPlayingPanels.css';

// The options of this screen, over the screen itself. They are also in the settings of the app
function NowPlayingSettings() {
  const { resetNowPlaying } = useSettings();
  return (
    <div className="np-panel">
      <div className="np-panel-header">
        <h3 className="np-panel-title">{t('Now playing settings')}</h3>
        <Button text={t('Reset')} variant="secondary" icon="refresh" onClick={resetNowPlaying} />
      </div>
      <NowPlayingOptions />
    </div>
  );
}

export default NowPlayingSettings;
