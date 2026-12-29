import Button from '../Atoms/generalbutton.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import '../Molecules/PlaybackActions.css';

// The four playback buttons shared by every track list
function PlaybackActions({ tracks }) {
  const { playQueue, playShuffled, enqueueNext, enqueueLast } = usePlayer();
  const isEmpty = tracks.length === 0;

  return (
    <div className="playback-actions">
      <Button text="Play" variant="primary" icon="play" disabled={isEmpty} onClick={() => playQueue(tracks)} />
      <Button text="Shuffle" variant="primary" icon="shuffle" disabled={isEmpty} onClick={() => playShuffled(tracks)} />
      <Button text="Play next" variant="primary" icon="queue-next" disabled={isEmpty} onClick={() => enqueueNext(tracks)} />
      <Button text="Add to queue" variant="primary" icon="next" disabled={isEmpty} onClick={() => enqueueLast(tracks)} />
    </div>
  );
}

export default PlaybackActions;
