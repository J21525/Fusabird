import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Text from '../Atoms/generalText.jsx';
import Toggle from '../Atoms/generalToggle.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import { getArtistOptions, updateArtistOptions } from '../../services/adminService.js';
import { t } from '../../i18n/index.js';

const QUERY_KEY = ['admin', 'artists'];

// Whether administrators can look for information about the artists on the Internet
function ArtistLookupSetting() {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState('');
  const { data } = useQuery({ queryKey: QUERY_KEY, queryFn: getArtistOptions, staleTime: 0 });
  if (!data) return null;

  const change = async (lookup) => {
    setMessage('');
    try {
      queryClient.setQueryData(QUERY_KEY, await updateArtistOptions({ lookup }));
    } catch (caught) {
      setMessage(caught.message);
    }
  };

  return (
    <section className="stats-panel">
      <Text text={t('Artists')} variant="song" />
      <SettingRow
        title={t('Look for information on the Internet')}
        description={t('Adds a search to “Edit artist”. It sends the name of the artist to MusicBrainz, and reads Wikipedia and Wikimedia Commons. You review everything before saving it.')}
      >
        <Toggle label={t('Look for information on the Internet')} checked={data.lookup} onChange={change} />
      </SettingRow>
      {message && <p className="admin-status is-error" role="alert">{message}</p>}
    </section>
  );
}

export default ArtistLookupSetting;
