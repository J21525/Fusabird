import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Text from '../Components/Atoms/generalText.jsx';
import Button from '../Components/Atoms/generalbutton.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import CardGrid from '../Components/Organisms/CardGrid.jsx';
import CollectionBrowser from '../Components/Organisms/CollectionBrowser.jsx';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { useLibrary } from '../hooks/useLibrary.js';
import { usePlayer } from '../hooks/usePlayer.js';
import { createPlaylist, getPlaylists } from '../services/musicService.js';
import { mapPlaylistToCard } from '../utils/mappers.js';
import { toTimestamp } from '../utils/sortValues.js';

const SORT_OPTIONS = {
  name: { label: 'Name', type: 'text', getValue: (playlist) => playlist.name },
  songCount: { label: 'Songs', type: 'number', getValue: (playlist) => playlist.songCount },
  duration: { label: 'Duration', type: 'number', getValue: (playlist) => playlist.duration },
  created: { label: 'Date created', type: 'number', getValue: (playlist) => toTimestamp(playlist.created) },
  changed: { label: 'Last modified', type: 'number', getValue: (playlist) => toTimestamp(playlist.changed) },
  owner: { label: 'Owner', type: 'text', getValue: (playlist) => playlist.owner },
};
const getSearchText = (playlist) => playlist.name;

function PlaylistsPage() {
  const navigate = useNavigate();
  const { playItem } = usePlayer();
  const { playlistsVersion, notifyPlaylistsChanged } = useLibrary();
  const { data: playlists, isLoading, error } = useRemoteData(getPlaylists, playlistsVersion);

  // The form opens with ?new=1 (also used by the sidebar's "New playlist" button)
  const [searchParams, setSearchParams] = useSearchParams();
  const isCreating = searchParams.get('new') === '1';
  const [name, setName] = useState('');
  const [formError, setFormError] = useState('');

  const closeForm = () => {
    setName('');
    setFormError('');
    setSearchParams({});
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      const created = await createPlaylist(trimmed);
      notifyPlaylistsChanged();
      if (created?.id) navigate(`/playlist/${created.id}`);
      else closeForm();
    } catch (err) {
      console.error(err);
      setFormError("The playlist couldn't be created. Please try again.");
    }
  };

  return (
    <section>
      <div className="page-header-row">
        <Text text="Playlists" variant="section" />
        {!isCreating && (
          <Button text="New playlist" variant="primary" icon="plus" onClick={() => setSearchParams({ new: '1' })} />
        )}
      </div>

      {isCreating && (
        <form className="create-playlist-form" onSubmit={handleCreate}>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Playlist name"
            aria-label="Playlist name"
            autoFocus
          />
          <Button text="Create" variant="primary" disabled={!name.trim()} onClick={handleCreate} />
          <Button text="Cancel" variant="secondary" onClick={closeForm} />
          {formError && <EmptyState message={formError} />}
        </form>
      )}

      <CollectionBrowser
        items={playlists ?? []}
        sortOptions={SORT_OPTIONS}
        getSearchText={getSearchText}
        searchPlaceholder="Filter by name"
        isLoading={isLoading}
        error={error}
        emptyMessage="You have no playlists yet. Create the first one with the “New playlist” button."
        renderItems={(visiblePlaylists) => (
          <CardGrid items={visiblePlaylists.map(mapPlaylistToCard)} onPlayItem={playItem} />
        )}
      />
    </section>
  );
}

export default PlaylistsPage;
