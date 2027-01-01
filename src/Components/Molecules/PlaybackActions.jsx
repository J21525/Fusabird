import Button from '../Atoms/generalbutton.jsx';
import ExpandingButton from './ExpandingButton.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { showNotice } from '../../utils/notices.js';
import { burst } from '../../utils/particles.js';
import { plural, t } from '../../i18n/index.js';
import '../Molecules/PlaybackActions.css';

// The playback buttons shared by every track list
// hasMenu: there is an options menu next to them, which already adds the songs to the queue
function PlaybackActions({ tracks, hasMenu = false }) {
  const { playQueue, playShuffled, enqueueNext, enqueueLast } = usePlayer();
  const isEmpty = tracks.length === 0;

  const add = (event, enqueue, text) => {
    burst(event.currentTarget, 'add');
    enqueue(tracks);
    showNotice(text);
  };

  return (
    <div className="playback-actions">
      <Button text={t('Play')} variant="primary" icon="play" disabled={isEmpty} onClick={() => playQueue(tracks)} />
      <Button text={t('Shuffle')} variant="secondary" icon="shuffle" disabled={isEmpty} onClick={() => playShuffled(tracks)} />
      {!hasMenu && (
        <ExpandingButton
          label={t('Add these songs to the queue')}
          disabled={isEmpty}
          actions={[
            { label: t('Play next'), icon: 'queue-next', onClick: (event) => add(event, enqueueNext, plural(tracks.length, '{count} song added after the one playing.', '{count} songs added after the one playing.')) },
            { label: t('Add to queue'), icon: 'queue', onClick: (event) => add(event, enqueueLast, plural(tracks.length, '{count} song added to the end of the queue.', '{count} songs added to the end of the queue.')) },
          ]}
        />
      )}
    </div>
  );
}

export default PlaybackActions;
