import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Text from '../Atoms/generalText.jsx';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import { getPlaylistLimits, updatePlaylistLimits } from '../../services/adminService.js';
import { localized, t } from '../../i18n/index.js';
import '../Organisms/AdminPanels.css';

const QUERY_KEY = ['admin', 'playlists'];
const optionsOf = (values) => [{ value: null, label: t('No limit') }, ...values.map((value) => ({ value, label: String(value) }))];
const SONGS = localized(() => optionsOf([50, 100, 250, 500, 1000]));
const PLAYLISTS = localized(() => optionsOf([5, 10, 25, 50, 100]));

function PlaylistLimits() {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState('');
  const { data, error, isPending } = useQuery({ queryKey: QUERY_KEY, queryFn: getPlaylistLimits, staleTime: 0 });

  const change = async (changes) => {
    setMessage('');
    try {
      queryClient.setQueryData(QUERY_KEY, await updatePlaylistLimits(changes));
    } catch (caught) {
      setMessage(caught.message);
    }
  };

  if (isPending) return <Text text={t('Loading the limits…')} />;
  if (error) return <Text text={error.message} />;

  return (
    <div className="admin-panel">
      <p className="admin-text">
        {t("The limits don't apply to administrators. A playlist that is already over the limit keeps its songs, but no more can be added.")}
      </p>
      <div>
        <SettingRow title={t('Songs per playlist')}>
          <SegmentedControl label={t('Songs per playlist')} options={SONGS} value={data.songs} onChange={(songs) => change({ songs })} />
        </SettingRow>
        <SettingRow title={t('Playlists per user')}>
          <SegmentedControl label={t('Playlists per user')} options={PLAYLISTS} value={data.playlists} onChange={(playlists) => change({ playlists })} />
        </SettingRow>
      </div>
      <p className="admin-status is-error" role="alert">{message}</p>
    </div>
  );
}

export default PlaylistLimits;
