import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Button from '../Atoms/generalbutton.jsx';
import Text from '../Atoms/generalText.jsx';
import SongToAdd from '../Molecules/SongToAdd.jsx';
import { addSongsToPlaylist, getPlaylistSuggestions } from '../../services/playlistService.js';
import { t } from '../../i18n/index.js';

// Songs that go with the ones of a playlist. They stay in place while some are added.
function PlaylistSuggestions({ playlistId, onAdded }) {
  const [states, setStates] = useState({});
  const [error, setError] = useState('');
  const { data, isFetching, refetch } = useQuery({
    queryKey: ['playlist-suggestions', playlistId],
    queryFn: () => getPlaylistSuggestions(playlistId),
    staleTime: Infinity,
    gcTime: 0,
  });
  if (!data?.length) return null;

  const add = async (song) => {
    const setState = (state) => setStates((current) => ({ ...current, [song.id]: state }));
    setState('busy');
    setError('');
    try {
      const { duplicates } = await addSongsToPlaylist(playlistId, [song.id], states[song.id] === 'repeated' ? 'add' : 'ask');
      setState(duplicates > 0 ? 'repeated' : 'done');
      if (duplicates === 0) onAdded();
    } catch (caught) {
      setState(undefined);
      setError(caught.message);
    }
  };

  return (
    <section className="playlist-suggestions">
      <div className="page-header-row">
        <Text text={t('Suggested songs')} variant="section" />
        <Button text={t('Show others')} icon="refresh" disabled={isFetching} onClick={() => refetch()} />
      </div>
      {error && <p role="alert">{error}</p>}
      <ul className="playlist-rows">
        {data.map((song) => (
          <SongToAdd key={song.id} song={song} state={states[song.id]} onAdd={() => add(song)} />
        ))}
      </ul>
    </section>
  );
}

export default PlaylistSuggestions;
