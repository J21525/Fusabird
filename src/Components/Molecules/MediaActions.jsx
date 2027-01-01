import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MenuAction } from './OptionsMenu.jsx';
import PlaylistPicker from './PlaylistPicker.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { showNotice } from '../../utils/notices.js';
import { t } from '../../i18n/index.js';

// Options of a song, album, artist or playlist. The order is always the same: play, keep, go to, remove.
// loadTracks: async function with its songs. isSingle: only one, so there is nothing to shuffle.
// favorite: { isOn, toggle(icon) }. links: [{ icon, label, to }], without the page that is already open.
// extra: another option, under the one of the playlists. removal: { icon, label, run(button) }. onStart: called when its songs start to play.
function MediaActions({ name, loadTracks, isSingle = false, isEmpty = false, favorite, links = [], extra, removal, onStart, onClose }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { playShuffled, enqueueNext, enqueueLast } = usePlayer();
  const [isPicking, setIsPicking] = useState(false);
  const otherPages = links.filter((link) => link.to !== pathname);

  // The menu closes at once and the songs are requested meanwhile
  const withTracks = async (apply, text) => {
    onClose();
    try {
      const tracks = await loadTracks();
      if (tracks.length === 0) {
        showNotice(t('“{name}” has no songs.', { name }));
        return;
      }
      apply(tracks);
      if (text) showNotice(text);
    } catch (error) {
      console.error(error);
      showNotice(t("The songs of “{name}” couldn't be loaded. Check the connection and try again.", { name }));
    }
  };

  const shuffle = () =>
    withTracks((tracks) => {
      onStart?.();
      playShuffled(tracks);
    });

  return (
    <>
      {!isEmpty && (
        <>
          {!isSingle && <MenuAction icon="shuffle" label={t('Shuffle')} onClick={shuffle} />}
          <MenuAction icon="queue-next" label={t('Play next')} onClick={() => withTracks(enqueueNext, t('“{name}” plays next.', { name }))} />
          <MenuAction icon="queue" label={t('Add to queue')} onClick={() => withTracks(enqueueLast, t('“{name}” is at the end of the queue.', { name }))} />
          <hr className="menu-divider" />
        </>
      )}
      {favorite && (
        <MenuAction
          icon={favorite.isOn ? 'heart' : 'heart-outline'}
          label={favorite.isOn ? t('Remove from favorites') : t('Add to favorites')}
          onClick={(event) => favorite.toggle(event.currentTarget.querySelector('.icon'))}
        />
      )}
      {!isEmpty && (
        <>
          <MenuAction icon="playlist-add" label={t('Add to playlist')} expanded={isPicking} onClick={() => setIsPicking((open) => !open)} />
          <div className={`menu-more${isPicking ? ' is-open' : ''}`} inert={!isPicking}>
            <div>
              <PlaylistPicker loadSongIds={async () => (await loadTracks()).map((track) => track.id)} onClose={onClose} />
            </div>
          </div>
        </>
      )}
      {extra}
      {otherPages.length > 0 && <hr className="menu-divider" />}
      {otherPages.map((link) => (
        <MenuAction
          key={link.to}
          icon={link.icon}
          label={link.label}
          onClick={() => {
            onClose();
            navigate(link.to);
          }}
        />
      ))}
      {removal && (
        <>
          <hr className="menu-divider" />
          <MenuAction
            icon={removal.icon}
            label={removal.label}
            onClick={(event) => {
              removal.run(event.currentTarget);
              onClose();
            }}
          />
        </>
      )}
    </>
  );
}

export default MediaActions;
