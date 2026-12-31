import { useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { useLibrary } from '../../hooks/useLibrary.js';
import { addSongsToPlaylist, createPlaylist, getPlaylistOptions, getPlaylists } from '../../services/playlistService.js';
import { burst } from '../../utils/particles.js';
import { plural, t } from '../../i18n/index.js';
import '../Molecules/PlaylistPicker.css';

// loadSongIds: async function with the ids of the songs to add
// Mounted only while the menu is open, so rows don't each request the playlists
function PlaylistPicker({ loadSongIds, onClose }) {
  const { playlistsVersion, notifyPlaylistsChanged } = useLibrary();
  const { data: playlists, isLoading } = useRemoteData(getPlaylists, playlistsVersion);
  const { data: options } = useRemoteData(getPlaylistOptions, null, { staleTime: 0 });
  const [message, setMessage] = useState('');
  const [newName, setNewName] = useState('');
  const [repeated, setRepeated] = useState(null); // { playlist, songIds, duplicates }: waiting for an answer

  const finish = (text, button) => {
    if (button?.isConnected) burst(button, 'add');
    setMessage(text);
    notifyPlaylistsChanged();
    setTimeout(onClose, 900);
  };

  const add = async (playlist, songIds, duplicates, button) => {
    try {
      const result = await addSongsToPlaylist(playlist.id, songIds, duplicates);
      if (result.duplicates > 0) {
        setRepeated({ playlist, songIds, duplicates: result.duplicates });
        return;
      }
      setRepeated(null);
      finish(t('Added to “{name}”', { name: playlist.name }), button);
    } catch (error) {
      setRepeated(null);
      setMessage(error.message);
    }
  };

  const handleAdd = async (playlist, button) => {
    try {
      await add(playlist, await loadSongIds(), 'ask', button);
    } catch (error) {
      console.error(error);
      setMessage(t("It couldn't be added. Check the connection and try again."));
    }
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const button = event.currentTarget.querySelector('button');
    try {
      await createPlaylist(name, await loadSongIds());
      finish(t('Playlist “{name}” created', { name }), button);
    } catch (error) {
      setMessage(error.message);
    }
  };

  if (repeated) {
    const { playlist, songIds, duplicates } = repeated;
    return (
      <div className="playlist-picker">
        <Text text={t('Add to playlist')} variant="label" />
        <p className="playlist-picker-message" role="alert">
          {songIds.length === 1
            ? t('This song is already in “{name}”.', { name: playlist.name })
            : plural(duplicates, '{count} song is repeated in “{name}”.', '{count} songs are repeated in “{name}”.', { name: playlist.name })}
        </p>
        <ul className="playlist-picker-list">
          {duplicates < songIds.length && (
            <li>
              <button type="button" onClick={() => add(playlist, songIds, 'skip')}>{t('Add only the new ones')}</button>
            </li>
          )}
          <li>
            <button type="button" onClick={() => add(playlist, songIds, 'add')}>{t('Add anyway')}</button>
          </li>
          <li>
            <button type="button" onClick={() => setRepeated(null)}>{t('Go back')}</button>
          </li>
        </ul>
      </div>
    );
  }

  return (
    <div className="playlist-picker">
      <Text text={t('Add to playlist')} variant="label" />

      {message ? (
        <p className="playlist-picker-message" role="status">{message}</p>
      ) : (
        <>
          {isLoading && <p className="playlist-picker-message">{t('Loading playlists...')}</p>}
          <ul className="playlist-picker-list">
            {(playlists ?? []).filter((playlist) => playlist.canAdd).map((playlist) => (
              <li key={playlist.id}>
                <button type="button" onClick={(event) => handleAdd(playlist, event.currentTarget)}>
                  {playlist.name}
                </button>
              </li>
            ))}
          </ul>
          {options?.permissions.createPlaylists !== false && (
            <form className="playlist-picker-form" onSubmit={handleCreate}>
              <input
                type="text"
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder={t('New playlist...')}
                aria-label={t('New playlist name')}
                maxLength={200}
              />
              <button type="submit" disabled={!newName.trim()}>
                {t('Create')}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}

export default PlaylistPicker;
