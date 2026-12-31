import { useState } from 'react';
import { PlayerContext } from './PlayerContext.js';
import { getAlbumTracks } from '../services/musicService';
import { getPlaylistTracks } from '../services/playlistService.js';
import { mapSongToTrack } from '../utils/mappers';
import { shuffleArray } from '../utils/shuffle';
import { recordPlaylistPlay } from '../utils/listeningHistory.js';
import { animateList } from '../utils/motion.js';
import { dismissNotice, showNotice } from '../utils/notices.js';
import { t } from '../i18n/index.js';

const REPEAT_MODES = ['off', 'all', 'one'];

const removeFirstById = (list, id) => {
  const index = list.findIndex((track) => track.id === id);
  return index === -1 ? list : list.filter((_, i) => i !== index);
};

const insertAt = (list, index, item) => [...list.slice(0, index), item, ...list.slice(index)];

// Undoing moves the rows of the queue if it is on screen
const restoreQueue = (restore) => animateList(document.querySelector('.queue-list'), restore);

function PlayerProvider({ children }) {
  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isShuffled, setIsShuffled] = useState(false);
  const [originalQueue, setOriginalQueue] = useState(null); // original order, kept while shuffled
  const [repeatMode, setRepeatMode] = useState('off'); // 'off' | 'all' | 'one'

  const currentTrack = queue[currentIndex] ?? null;

  /* Playback */

  const playQueue = (tracks, startIndex = 0) => {
    if (tracks.length === 0) return;
    dismissNotice('queue');
    setQueue(tracks);
    setOriginalQueue(null);
    setIsShuffled(false);
    setCurrentIndex(Math.max(startIndex, 0));
  };

  const playShuffled = (tracks) => {
    if (tracks.length === 0) return;
    dismissNotice('queue');
    setOriginalQueue(tracks);
    setQueue(shuffleArray(tracks));
    setIsShuffled(true);
    setCurrentIndex(0);
  };

  // Called when a card's cover is clicked
  const playItem = async (item, siblings = []) => {
    try {
      if (item.kind === 'song') {
        const tracks = siblings.filter((s) => s.kind === 'song').map((s) => s.track);
        playQueue(tracks, tracks.findIndex((t) => t.id === item.track.id));
        return;
      }
      if (item.kind === 'playlist') recordPlaylistPlay({ id: item.id, name: item.title });
      const songs =
        item.kind === 'playlist'
          ? await getPlaylistTracks(item.id)
          : await getAlbumTracks(item.id);
      playQueue(songs.map(mapSongToTrack));
    } catch (error) {
      console.error('Could not play item', error);
    }
  };

  /* Queue */

  // "Play next": insert right after the current song
  const enqueueNext = (tracks) => {
    if (tracks.length === 0) return;
    if (queue.length === 0) {
      playQueue(tracks);
      return;
    }
    dismissNotice('queue');
    setQueue((current) => [
      ...current.slice(0, currentIndex + 1),
      ...tracks,
      ...current.slice(currentIndex + 1),
    ]);
    setOriginalQueue((original) => (original ? [...original, ...tracks] : original));
  };

  // "Add to queue": append to the end
  const enqueueLast = (tracks) => {
    if (tracks.length === 0) return;
    if (queue.length === 0) {
      playQueue(tracks);
      return;
    }
    dismissNotice('queue');
    setQueue((current) => [...current, ...tracks]);
    setOriginalQueue((original) => (original ? [...original, ...tracks] : original));
  };

  // Autoplay: append songs and jump to the first of them
  const appendAndAdvance = (tracks) => {
    if (tracks.length === 0) return;
    dismissNotice('queue');
    setQueue((current) => [...current, ...tracks]);
    setOriginalQueue((original) => (original ? [...original, ...tracks] : original));
    setCurrentIndex((index) => index + 1);
  };

  const removeFromQueue = (index) => {
    if (index < 0 || index >= queue.length) return;
    const removed = queue[index];
    const newQueue = queue.filter((_, i) => i !== index);
    const originalIndex = originalQueue?.findIndex((track) => track.id === removed.id) ?? -1;

    setOriginalQueue((original) => (original ? removeFirstById(original, removed.id) : original));
    setQueue(newQueue);

    if (newQueue.length === 0) {
      setCurrentIndex(0);
    } else if (index < currentIndex) {
      setCurrentIndex(currentIndex - 1);
    } else if (index === currentIndex) {
      setCurrentIndex(Math.min(currentIndex, newQueue.length - 1));
    }

    // The song that is playing stays the same after undoing
    const undo = () => {
      setQueue((current) => insertAt(current, index, removed));
      setOriginalQueue((original) => (original && originalIndex !== -1 ? insertAt(original, originalIndex, removed) : original));
      if (newQueue.length > 0) setCurrentIndex((current) => (index <= current ? current + 1 : current));
    };
    showNotice(t('“{name}” left the queue.', { name: removed.title }), { scope: 'queue', onUndo: () => restoreQueue(undo) });
  };

  const moveInQueue = (from, to) => {
    setQueue((current) => insertAt(current.filter((_, i) => i !== from), to, current[from]));
    setCurrentIndex((current) => {
      if (current === from) return to;
      if (from < current && to >= current) return current - 1;
      if (from > current && to <= current) return current + 1;
      return current;
    });
  };

  // Keep only the song that is playing
  const clearQueue = () => {
    const undo = () => {
      setQueue(queue);
      setCurrentIndex(currentIndex);
      setOriginalQueue(originalQueue);
      setIsShuffled(isShuffled);
    };
    showNotice(t('Only the song that is playing stays in the queue.'), { scope: 'queue', onUndo: () => restoreQueue(undo) });
    setQueue(currentTrack ? [currentTrack] : []);
    setCurrentIndex(0);
    setOriginalQueue(null);
    setIsShuffled(false);
  };

  const playAt = (index) => {
    if (index >= 0 && index < queue.length) setCurrentIndex(index);
  };

  /* Navigation */

  const playNext = () =>
    setCurrentIndex((index) => {
      if (index < queue.length - 1) return index + 1;
      return repeatMode === 'all' ? 0 : index;
    });

  const playPrevious = () => setCurrentIndex((index) => Math.max(index - 1, 0));

  /* Shuffle and repeat */

  const toggleShuffle = () => {
    dismissNotice('queue');
    if (queue.length === 0) {
      setIsShuffled((value) => !value);
      return;
    }
    if (!isShuffled) {
      // The current song stays first and the rest are shuffled
      const rest = shuffleArray(queue.filter((_, i) => i !== currentIndex));
      setOriginalQueue(queue);
      setQueue([currentTrack, ...rest]);
      setCurrentIndex(0);
      setIsShuffled(true);
    } else {
      // Restore the original order, keeping the current song
      const restored = originalQueue ?? queue;
      const restoredIndex = restored.findIndex((track) => track.id === currentTrack?.id);
      setQueue(restored);
      setCurrentIndex(Math.max(restoredIndex, 0));
      setOriginalQueue(null);
      setIsShuffled(false);
    }
  };

  const cycleRepeatMode = () =>
    setRepeatMode((mode) => REPEAT_MODES[(REPEAT_MODES.indexOf(mode) + 1) % REPEAT_MODES.length]);

  const value = {
    queue,
    currentIndex,
    currentTrack,
    isShuffled,
    repeatMode,
    playQueue,
    playShuffled,
    playItem,
    playAt,
    playNext,
    playPrevious,
    enqueueNext,
    enqueueLast,
    appendAndAdvance,
    removeFromQueue,
    moveInQueue,
    clearQueue,
    toggleShuffle,
    cycleRepeatMode,
  };

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export default PlayerProvider;
