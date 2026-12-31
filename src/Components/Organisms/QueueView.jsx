import { useEffect, useRef, useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import Button from '../Atoms/generalbutton.jsx';
import QueueItem from '../Molecules/QueueItem.jsx';
import SaveQueue from '../Molecules/SaveQueue.jsx';
import { useListDrag } from '../../hooks/useListDrag.js';
import { usePlayer } from '../../hooks/usePlayer.js';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { getPlaylistOptions } from '../../services/playlistService.js';
import { burst } from '../../utils/particles.js';
import { animateList } from '../../utils/motion.js';
import { scrollElementInContainer } from '../../utils/scrollToElement.js';
import { plural, t } from '../../i18n/index.js';
import '../Organisms/QueueView.css';

// Gives each row a key that follows its song when the order changes, even if the song is there more than once
const withKeys = (queue) => {
  const seen = new Map();
  return queue.map((track) => {
    const times = (seen.get(track.id) ?? 0) + 1;
    seen.set(track.id, times);
    return { track, key: `${track.id}-${times}` };
  });
};

// Playback queue. Off-screen rows aren't painted (content-visibility), so long queues stay smooth
// without incremental loading.
function QueueView() {
  const { queue, currentIndex, currentTrack, playAt, removeFromQueue, moveInQueue, clearQueue } = usePlayer();
  const scrollRef = useRef(null);
  const listRef = useRef(null);
  const activeItemRef = useRef(null);
  const [announcement, setAnnouncement] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const { data: options } = useRemoteData(getPlaylistOptions, null, { staleTime: 0 });

  const handleMove = (from, to) => {
    setAnnouncement(t('{name} is now number {position} of {total}.', { name: queue[from].title, position: to + 1, total: queue.length }));
    moveInQueue(from, to);
  };
  const drag = useListDrag(scrollRef, handleMove);

  const playNext = (index) => {
    const to = index < currentIndex ? currentIndex : currentIndex + 1;
    animateList(listRef.current, () => handleMove(index, to));
  };

  // Keep the current song in view when the queue opens or the track changes, but not when the order does
  useEffect(() => {
    scrollElementInContainer(scrollRef.current, activeItemRef.current, { smooth: false });
  }, [currentTrack]);

  return (
    <div className="queue-view">
      <div className="queue-view-header">
        <Text text={plural(queue.length, '{count} song', '{count} songs')} />
        <div className="queue-view-actions">
          {options?.permissions.createPlaylists && (
            <Button text={t('Save as playlist')} icon="playlist-add" disabled={queue.length === 0} expanded={isSaving} onClick={() => setIsSaving((open) => !open)} />
          )}
          <Button
            text={t('Clear')}
            variant="secondary"
            disabled={queue.length <= 1}
            onClick={() => {
              burst(scrollRef.current, 'remove');
              animateList(listRef.current, clearQueue);
            }}
          />
        </div>
      </div>

      {isSaving && <SaveQueue songIds={queue.map((track) => track.id)} onClose={() => setIsSaving(false)} />}

      <div className="queue-view-scroll" ref={scrollRef}>
        <ul className="panel-list queue-list" ref={listRef}>
          {withKeys(queue).map(({ track, key }, index) => (
            <QueueItem
              key={key}
              ref={index === currentIndex ? activeItemRef : null}
              track={track}
              isActive={index === currentIndex}
              onSelect={() => playAt(index)}
              onRemove={() => animateList(listRef.current, () => removeFromQueue(index))}
              onPlayNext={index === currentIndex || index === currentIndex + 1 ? undefined : () => playNext(index)}
              onGrab={queue.length > 1 ? (event) => drag.start(event, index) : undefined}
              onGrabKey={(event) => drag.moveWithKeys(event, index, queue.length)}
            />
          ))}
        </ul>
      </div>
      <p className="visually-hidden" aria-live="polite">{announcement}</p>
    </div>
  );
}

export default QueueView;
