import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Button from '../Atoms/generalbutton.jsx';
import Text from '../Atoms/generalText.jsx';
import EmptyState from '../Molecules/EmptyState.jsx';
import SongToAdd from '../Molecules/SongToAdd.jsx';
import { addSongsToPlaylist, getPlaylistSuggestions } from '../../services/playlistService.js';
import { t } from '../../i18n/index.js';

// Songs that go with the ones of a playlist. They stay in place while some are added.
// isInWindow: inside "Add songs", which has its own title
function PlaylistSuggestions({ playlistId, onAdded, isInWindow = false }) {
  const [states, setStates] = useState({});
  const [error, setError] = useState('');
  const { data, error: loadError, isPending, isFetching, refetch } = useQuery({
    queryKey: ['playlist-suggestions', playlistId],
    queryFn: () => getPlaylistSuggestions(playlistId),
    staleTime: Infinity,
    gcTime: 0,
  });
  if (!data?.length) {
    if (!isInWindow) return null;
    if (isPending) return <Text text={t('Loading songs…')} />;
    return loadError ? (
      <EmptyState message={loadError.message} mood="offline" isSmall />
    ) : (
      <EmptyState message={t('There is nothing else to recommend for this playlist.')} mood="listening" isSmall />
    );
  }
  const pending = data.filter((song) => states[song.id] !== 'done');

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

  const addAll = async () => {
    const ids = pending.map((song) => song.id);
    const setAll = (state) => setStates((current) => ({ ...current, ...Object.fromEntries(ids.map((id) => [id, state])) }));
    setAll('busy');
    setError('');
    try {
      await addSongsToPlaylist(playlistId, ids, 'skip');
      setAll('done');
      onAdded();
    } catch (caught) {
      setAll(undefined);
      setError(caught.message);
    }
  };

  return (
    <section className={isInWindow ? undefined : 'playlist-suggestions'}>
      <div className="page-header-row">
        {!isInWindow && <Text text={t('Suggested songs')} variant="section" />}
        <div className="page-header-actions">
          <Button text={t('Add all')} icon="playlist-add" disabled={pending.length === 0 || isFetching} onClick={addAll} />
          <Button text={t('Show others')} icon="refresh" disabled={isFetching} onClick={() => refetch()} />
        </div>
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
