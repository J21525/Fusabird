import { useEffect, useState } from 'react';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import Button from '../Atoms/generalbutton.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import Input from '../Atoms/generalInput.jsx';
import LazyImage from '../Atoms/generalLazyImage.jsx';
import Select from '../Atoms/generalSelect.jsx';
import Text from '../Atoms/generalText.jsx';
import Dialog from '../Molecules/Dialog.jsx';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { getGenres } from '../../services/musicService.js';
import { addSongsToPlaylist, findSongsToAdd } from '../../services/playlistService.js';
import { getSongCoverUrl } from '../../utils/mappers.js';
import { t } from '../../i18n/index.js';
import '../Molecules/FilterBar.css';
import '../Molecules/QueueItem.css';
import '../Molecules/SearchBar.css';
import './PlaylistDialogs.css';

const TYPING_MS = 250;

// state: undefined, 'busy', 'done' or 'repeated'
function SongRow({ song, state, onAdd }) {
  return (
    <li className="queue-item">
      <LazyImage className="queue-item-cover" src={getSongCoverUrl(song, 100)} />
      <div className="queue-item-info">
        <Text text={song.title} variant="song" />
        <Text text={state === 'repeated' ? t('Already in the playlist') : song.artist} />
      </div>
      {state === 'done' ? (
        <span className="is-done">
          <Icon name="check" size={18} />
          {t('Added')}
        </span>
      ) : (
        <Button text={state === 'repeated' ? t('Add again') : t('Add')} disabled={state === 'busy'} onClick={onAdd} />
      )}
    </li>
  );
}

// Finds songs of the library and adds them one by one
function SongPicker({ playlist, decades, onAdded, onClose }) {
  const { data: genres } = useRemoteData(getGenres, null);
  const [text, setText] = useState('');
  const [filters, setFilters] = useState({ text: '', genre: '', decade: '', favorites: false, new: true });
  const [states, setStates] = useState({});
  const [error, setError] = useState('');
  const change = (changes) => setFilters((current) => ({ ...current, ...changes }));

  useEffect(() => {
    const timer = setTimeout(() => setFilters((current) => ({ ...current, text: text.trim() })), TYPING_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const query = useInfiniteQuery({
    queryKey: ['playlist-candidates', playlist.id, filters],
    queryFn: ({ pageParam }) => findSongsToAdd(playlist.id, filters, pageParam),
    initialPageParam: 0,
    // Songs added meanwhile are no longer counted by the server when only the new ones are listed
    getNextPageParam: (last, pages) => {
      if (!last.hasMore) return undefined;
      const seen = pages.flatMap((page) => page.songs);
      return filters.new ? seen.filter((song) => states[song.id] !== 'done').length : seen.length;
    },
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 0,
  });
  const songs = [...new Map((query.data?.pages ?? []).flatMap((page) => page.songs).map((song) => [song.id, song])).values()];

  const add = async (song) => {
    const setState = (state) => setStates((current) => ({ ...current, [song.id]: state }));
    const isRepeated = states[song.id] === 'repeated';
    setState('busy');
    setError('');
    try {
      const { duplicates } = await addSongsToPlaylist(playlist.id, [song.id], isRepeated ? 'add' : 'ask');
      setState(duplicates > 0 ? 'repeated' : 'done');
      if (duplicates === 0) onAdded();
    } catch (caught) {
      setState(undefined);
      setError(caught.message);
    }
  };

  const chips = [
    { key: 'new', label: t('Not in the playlist') },
    { key: 'favorites', label: t('Favorites') },
  ];

  return (
    <Dialog
      title={t('Add songs')}
      onClose={onClose}
      footer={
        <>
          {error && <p className="dialog-error" role="alert">{error}</p>}
          <Button text={t('Done')} variant="primary" onClick={onClose} />
        </>
      }
    >
      <div className="playlist-form">
        <div className="search-container collection-search">
          <span className="search-icon">
            <Icon name="search" size={18} />
          </span>
          <Input placeholder={t('Search by title, artist or album')} value={text} onChange={(event) => setText(event.target.value)} />
        </div>
        <div className="filter-bar" role="group" aria-label={t('Quick filters')}>
          {chips.map(({ key, label }) => (
            <button key={key} type="button" className="filter-chip" aria-pressed={filters[key]} onClick={() => change({ [key]: !filters[key] })}>
              <Icon name={filters[key] ? 'check' : 'plus'} size={16} />
              {label}
            </button>
          ))}
          {genres?.length > 0 && (
            <Select
              label={t('Genre')}
              options={[{ value: '', label: t('All genres') }, ...genres.map(({ value }) => ({ value, label: value }))]}
              value={filters.genre}
              onChange={(genre) => change({ genre })}
            />
          )}
          {decades.length > 0 && (
            <Select
              label={t('Decade')}
              options={[{ value: '', label: t('All decades') }, ...decades.map((decade) => ({ value: String(decade), label: t('{decade}s', { decade }) }))]}
              value={filters.decade}
              onChange={(decade) => change({ decade })}
            />
          )}
        </div>
      </div>

      {query.error && <Text text={query.error.message} />}
      {query.isPending && <Text text={t('Loading songs…')} />}
      {query.data && songs.length === 0 && <Text text={t('No songs match these filters. Remove one of them or change the text.')} />}
      <ul className="playlist-rows">
        {songs.map((song) => (
          <SongRow key={song.id} song={song} state={states[song.id]} onAdd={() => add(song)} />
        ))}
      </ul>
      {query.hasNextPage && (
        <div>
          <Button text={t('Show more')} disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()} />
        </div>
      )}
    </Dialog>
  );
}

export default SongPicker;
