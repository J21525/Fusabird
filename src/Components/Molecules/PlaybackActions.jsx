import Button from '../Atoms/generalbutton.jsx';
import ExpandingButton from './ExpandingButton.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { showNotice } from '../../utils/notices.js';
import { burst } from '../../utils/particles.js';
import '../Molecules/PlaybackActions.css';

// The playback buttons shared by every track list
function PlaybackActions({ tracks }) {
  const { playQueue, playShuffled, enqueueNext, enqueueLast } = usePlayer();
  const isEmpty = tracks.length === 0;
  const count = `${tracks.length.toLocaleString('en')} ${tracks.length === 1 ? 'song' : 'songs'}`;

  const add = (event, enqueue, text) => {
    burst(event.currentTarget, 'add');
    enqueue(tracks);
    showNotice(text);
  };

  return (
    <div className="playback-actions">
      <Button text="Play" variant="primary" icon="play" disabled={isEmpty} onClick={() => playQueue(tracks)} />
      <Button text="Shuffle" variant="secondary" icon="shuffle" disabled={isEmpty} onClick={() => playShuffled(tracks)} />
      <ExpandingButton
        label="Add these songs to the queue"
        disabled={isEmpty}
        actions={[
          { label: 'Play next', icon: 'queue-next', onClick: (event) => add(event, enqueueNext, `${count} added after the one playing.`) },
          { label: 'Add to queue', icon: 'queue', onClick: (event) => add(event, enqueueLast, `${count} added to the end of the queue.`) },
        ]}
      />
    </div>
  );
}

export default PlaybackActions;
