import { useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { useLibrary } from '../../hooks/useLibrary.js';
import { addSongsToPlaylist, createPlaylist, getPlaylists } from '../../services/musicService.js';
import { burst } from '../../utils/particles.js';
import '../Molecules/PlaylistPicker.css';

// loadSongIds: async function with the ids of the songs to add
// Mounted only while the menu is open, so rows don't each request the playlists
function PlaylistPicker({ loadSongIds, onClose }) {
  const { playlistsVersion, notifyPlaylistsChanged } = useLibrary();
  const { data: playlists, isLoading } = useRemoteData(getPlaylists, playlistsVersion);
  const [message, setMessage] = useState('');
  const [newName, setNewName] = useState('');

  const finish = (text, button) => {
    burst(button, 'add');
    setMessage(text);
    notifyPlaylistsChanged();
    setTimeout(onClose, 900);
  };

  const handleAdd = async (playlist, button) => {
    try {
      await addSongsToPlaylist(playlist.id, await loadSongIds());
      finish(`Added to “${playlist.name}”`, button);
    } catch (error) {
      console.error(error);
      setMessage("It couldn't be added. Check the connection and try again.");
    }
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const button = event.currentTarget.querySelector('button');
    try {
      const songIds = await loadSongIds();
      const playlist = await createPlaylist(name);
      await addSongsToPlaylist(playlist.id, songIds);
      finish(`Playlist “${name}” created`, button);
    } catch (error) {
      console.error(error);
      setMessage("The playlist couldn't be created.");
    }
  };

  return (
    <div className="playlist-picker">
      <Text text="Add to playlist" variant="label" />

      {message ? (
        <p className="playlist-picker-message">{message}</p>
      ) : (
        <>
          {isLoading && <p className="playlist-picker-message">Loading playlists...</p>}
          <ul className="playlist-picker-list">
            {(playlists ?? []).map((playlist) => (
              <li key={playlist.id}>
                <button type="button" onClick={(event) => handleAdd(playlist, event.currentTarget)}>
                  {playlist.name}
                </button>
              </li>
            ))}
          </ul>
          <form className="playlist-picker-form" onSubmit={handleCreate}>
            <input
              type="text"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="New playlist..."
              aria-label="New playlist name"
            />
            <button type="submit" disabled={!newName.trim()}>
              Create
            </button>
          </form>
        </>
      )}
    </div>
  );
}

export default PlaylistPicker;
