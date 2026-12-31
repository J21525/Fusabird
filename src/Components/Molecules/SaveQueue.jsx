import { useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import { useLibrary } from '../../hooks/useLibrary.js';
import { createPlaylist } from '../../services/playlistService.js';
import { showNotice } from '../../utils/notices.js';
import { formatDate, t } from '../../i18n/index.js';

// Saves the songs of the queue, in their order, as a new playlist
function SaveQueue({ songIds, onClose }) {
  const { notifyPlaylistsChanged } = useLibrary();
  const [name, setName] = useState(() => t('Queue of {date}', { date: formatDate(Date.now(), { dateStyle: 'medium' }) }));
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    if (!name.trim()) return;
    setIsBusy(true);
    setError('');
    try {
      const created = await createPlaylist(name.trim(), songIds);
      notifyPlaylistsChanged();
      showNotice(t('The queue was saved as “{name}”.', { name: created.name }));
      onClose();
    } catch (caught) {
      setError(caught.message);
      setIsBusy(false);
    }
  };

  // Escape closes this form, and not the screen it is in
  const handleKeyDown = (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    onClose();
  };

  return (
    <form className="queue-save" onSubmit={save} onKeyDown={handleKeyDown}>
      <TextField id="queue-name" label={t('Playlist name')} value={name} onChange={setName} error={error} maxLength={200} autoComplete="off" autoFocus />
      <div className="queue-view-actions">
        <Button text={t('Save')} variant="primary" submit disabled={isBusy || !name.trim()} />
        <Button text={t('Cancel')} onClick={onClose} />
      </div>
    </form>
  );
}

export default SaveQueue;
