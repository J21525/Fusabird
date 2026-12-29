import { useEffect, useRef } from 'react';
import Text from '../Atoms/generalText.jsx';
import Button from '../Atoms/generalbutton.jsx';
import QueueItem from '../Molecules/QueueItem.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { scrollElementInContainer } from '../../utils/scrollToElement.js';
import '../Organisms/QueueView.css';

// Playback queue. Off-screen rows aren't painted (content-visibility), so long queues stay smooth
// without incremental loading.
function QueueView() {
  const { queue, currentIndex, playAt, removeFromQueue, clearQueue } = usePlayer();
  const scrollRef = useRef(null);
  const activeItemRef = useRef(null);

  // Keep the current song in view when the queue opens or the track changes
  useEffect(() => {
    scrollElementInContainer(scrollRef.current, activeItemRef.current, { smooth: false });
  }, [currentIndex]);

  return (
    <div className="queue-view">
      <div className="queue-view-header">
        <Text text={`${queue.length} ${queue.length === 1 ? 'song' : 'songs'}`} />
        <Button text="Clear" variant="secondary" disabled={queue.length <= 1} onClick={clearQueue} />
      </div>

      <div className="queue-view-scroll" ref={scrollRef}>
        <ul className="panel-list">
          {queue.map((track, index) => (
            <QueueItem
              key={`${track.id}-${index}`}
              ref={index === currentIndex ? activeItemRef : null}
              track={track}
              isActive={index === currentIndex}
              onSelect={() => playAt(index)}
              onRemove={() => removeFromQueue(index)}
            />
          ))}
        </ul>
      </div>
    </div>
  );
}

export default QueueView;
