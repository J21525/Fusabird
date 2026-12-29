import { useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { useLibrary } from '../../hooks/useLibrary.js';
import { addSongToPlaylist, createPlaylist, getPlaylists } from '../../services/musicService.js';
import '../Molecules/PlaylistPicker.css';

// Mounted only while the menu is open, so rows don't each request the playlists
function PlaylistPicker({ songId, onClose }) {
  const { playlistsVersion, notifyPlaylistsChanged } = useLibrary();
  const { data: playlists, isLoading } = useRemoteData(getPlaylists, playlistsVersion);
  const [message, setMessage] = useState('');
  const [newName, setNewName] = useState('');

  const finish = (text) => {
    setMessage(text);
    notifyPlaylistsChanged();
    setTimeout(onClose, 900);
  };

  const handleAdd = async (playlist) => {
    try {
      await addSongToPlaylist(playlist.id, songId);
      finish(`Added to "${playlist.name}"`);
    } catch (error) {
      console.error(error);
      setMessage("The song couldn't be added.");
    }
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    try {
      await createPlaylist(name, songId);
      finish(`Playlist "${name}" created`);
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
                <button type="button" onClick={() => handleAdd(playlist)}>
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
