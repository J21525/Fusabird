import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Text from '../Components/Atoms/generalText.jsx';
import Button from '../Components/Atoms/generalbutton.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import CardGrid from '../Components/Organisms/CardGrid.jsx';
import CollectionBrowser from '../Components/Organisms/CollectionBrowser.jsx';
import SmartPlaylistEditor from '../Components/Organisms/SmartPlaylistEditor.jsx';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { useLibrary } from '../hooks/useLibrary.js';
import { usePlayer } from '../hooks/usePlayer.js';
import { createPlaylist, getPlaylistOptions, getPlaylists } from '../services/playlistService.js';
import { mapPlaylistToCard } from '../utils/mappers.js';
import { toTimestamp } from '../utils/sortValues.js';
import { localized, t } from '../i18n/index.js';

const SORT_OPTIONS = localized(() => ({
  name: { label: t('Name'), type: 'text', getValue: (playlist) => playlist.name },
  songCount: { label: t('Songs'), type: 'number', getValue: (playlist) => playlist.songCount },
  duration: { label: t('Duration'), type: 'number', getValue: (playlist) => playlist.duration },
  created: { label: t('Date created'), type: 'number', getValue: (playlist) => toTimestamp(playlist.created) },
  changed: { label: t('Last modified'), type: 'number', getValue: (playlist) => toTimestamp(playlist.changed) },
  owner: { label: t('Owner'), type: 'text', getValue: (playlist) => playlist.owner },
}));
const getSearchText = (playlist) => playlist.name;

function PlaylistsPage() {
  const navigate = useNavigate();
  const { playItem } = usePlayer();
  const { playlistsVersion, notifyPlaylistsChanged } = useLibrary();
  const { data: playlists, isLoading, error } = useRemoteData(getPlaylists, playlistsVersion, { staleTime: 0 });
  const { data: options } = useRemoteData(getPlaylistOptions, null, { staleTime: 0 });
  const canCreate = options?.permissions.createPlaylists !== false;

  // The form opens with ?new=1 (also used by the sidebar's "New playlist" button)
  const [searchParams, setSearchParams] = useSearchParams();
  const isCreating = canCreate && searchParams.get('new') === '1';
  const [name, setName] = useState('');
  const [isSmartOpen, setIsSmartOpen] = useState(false);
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
      setFormError(err.message);
    }
  };

  return (
    <section>
      <div className="page-header-row">
        <Text text={t('Playlists')} variant="page" />
        {canCreate && !isCreating && (
          <div className="page-header-actions">
            <Button text={t('New playlist')} variant="primary" icon="plus" onClick={() => setSearchParams({ new: '1' })} />
            <Button text={t('New smart playlist')} icon="tune" onClick={() => setIsSmartOpen(true)} />
          </div>
        )}
      </div>

      {isCreating && (
        <form className="create-playlist-form" onSubmit={handleCreate}>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('Playlist name')}
            aria-label={t('Playlist name')}
            maxLength={200}
            autoFocus
          />
          <Button text={t('Create')} variant="primary" disabled={!name.trim()} onClick={handleCreate} />
          <Button text={t('Cancel')} variant="secondary" onClick={closeForm} />
          {formError && <EmptyState message={formError} />}
        </form>
      )}

      {isSmartOpen && (
        <SmartPlaylistEditor
          onClose={() => setIsSmartOpen(false)}
          onSaved={(created) => {
            notifyPlaylistsChanged();
            // In the place of the window, so going back doesn't open it again
            navigate(`/playlist/${created.id}`, { replace: true });
          }}
        />
      )}

      <CollectionBrowser
        items={playlists ?? []}
        sortOptions={SORT_OPTIONS}
        getSearchText={getSearchText}
        searchPlaceholder={t('Filter by name')}
        isLoading={isLoading}
        error={error}
        emptyMessage={canCreate ? t('You have no playlists yet. Create the first one with the “New playlist” button.') : t('Nobody has shared a playlist with you yet.')}
        renderItems={(visiblePlaylists) => (
          <CardGrid items={visiblePlaylists.map(mapPlaylistToCard)} onPlayItem={playItem} />
        )}
      />
    </section>
  );
}

export default PlaylistsPage;
