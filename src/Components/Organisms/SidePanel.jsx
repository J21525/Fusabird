import Text from '../Atoms/generalText.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import LyricsView from './LyricsView.jsx';
import QueueView from './QueueView.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { usePlayback } from '../../hooks/usePlayback.js';
import { useUi } from '../../hooks/useUi.js';
import { t } from '../../i18n/index.js';
import '../Organisms/SidePanel.css';

// Side panel with the lyrics or the queue. It is part of the app grid rather than an overlay,
// so the main content shrinks to make room for it.
function SidePanel() {
  const { sidePanel, closeSidePanel } = useUi();
  const { currentTrack: track } = usePlayer();
  const { currentTime, seekTo } = usePlayback();

  if (!sidePanel || !track) return null;

  const isLyrics = sidePanel === 'lyrics';

  return (
    <aside className="side-panel" aria-label={isLyrics ? t('Lyrics') : t('Queue')}>
      <div className="side-panel-header">
        <div className="side-panel-title">
          <Text text={isLyrics ? t('Lyrics') : t('Queue')} variant="section" />
          {isLyrics && <Text text={`${track.title} · ${track.artist}`} />}
        </div>
        <IconButton icon="close" label={t('Close panel')} onClick={closeSidePanel} />
      </div>

      <div className="side-panel-body">
        {isLyrics ? (
          <LyricsView trackId={track.id} currentTime={currentTime} onSeek={seekTo} />
        ) : (
          <QueueView />
        )}
      </div>
    </aside>
  );
}

export default SidePanel;
