import { useState } from 'react';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import VideoHealthPanel from './VideoHealthPanel.jsx';
import VideoList from './VideoList.jsx';
import VideoSyncPanel from './VideoSyncPanel.jsx';
import { updateVideos } from '../../services/adminService.js';
import { refreshVideoIndex } from '../../services/musicVideoService.js';
import { useVideoLibrary } from '../../hooks/useVideoLibrary.js';
import { localized, t } from '../../i18n/index.js';
import '../Organisms/AdminPanels.css';

const MATCHING_OPTIONS = localized(() => [
  { value: 'exact', label: t('Exact') },
  { value: 'flexible', label: t('Flexible') },
]);

// Video options that apply to everyone
function VideoAdminPanel() {
  const { index } = useVideoLibrary();
  const [error, setError] = useState('');

  const handleMatching = async (matching) => {
    setError('');
    try {
      await updateVideos({ matching });
      await refreshVideoIndex();
    } catch (caught) {
      setError(caught.message);
    }
  };

  return (
    <div className="admin-panel">
      <VideoSyncPanel />
      {index?.size > 0 && <VideoList entries={index.entries} />}
      {index?.size > 0 && <VideoHealthPanel entries={index.entries} />}
      <SettingRow
        title={t('Video matching')}
        description={t("Exact: artist and title must be the same as the song's (including parentheses, “Remastered”, “Take”...) and the album must match the folder. Flexible: ignores those details to find more videos. It applies to every user.")}
      >
        <SegmentedControl label={t('Video matching')} options={MATCHING_OPTIONS} value={index?.matching ?? 'exact'} onChange={handleMatching} />
      </SettingRow>
      {error && <p className="admin-status is-error" role="alert">{error}</p>}
    </div>
  );
}

export default VideoAdminPanel;
