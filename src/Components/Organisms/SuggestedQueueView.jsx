import Text from '../Atoms/generalText.jsx';
import Button from '../Atoms/generalbutton.jsx';
import EmptyState from '../Molecules/EmptyState.jsx';
import QueueItem from '../Molecules/QueueItem.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { loadSuggestedQueue } from '../../services/suggestions.js';
import { mapSongToTrack } from '../../utils/mappers.js';
import { t } from '../../i18n/index.js';
import '../Organisms/NowPlayingPanels.css';

// Queue suggested from the current song. It is display only: the real queue stays untouched until
// one of these songs is clicked, at which point this list becomes the queue.
function SuggestedQueueView({ track }) {
  const { playQueue } = usePlayer();
  const { data, isLoading, isFetching, error, refetch } = useRemoteData(loadSuggestedQueue, {
    id: track.id,
    genre: track.genre,
  });

  const tracks = (data ?? []).map(mapSongToTrack);

  return (
    <div className="np-panel">
      <div className="np-panel-header">
        <div>
          <h3 className="np-panel-title">{t('Suggested queue')}</h3>
          <Text text={t('Based on “{name}”', { name: track.title })} />
        </div>
        <Button
          text={isFetching ? t('Generating...') : t('Regenerate')}
          variant="secondary"
          icon="refresh"
          disabled={isFetching}
          onClick={() => refetch()}
        />
      </div>

      <Text text={t("Your current queue doesn't change until you play one of these songs.")} />

      {isLoading && <Text text={t('Generating suggestions...')} />}
      {error && !data && <EmptyState message={t("The suggested queue couldn't be generated.")} mood="offline" isSmall />}
      {data && tracks.length === 0 && <EmptyState message={t('No suggestions for this song.')} mood="listening" isSmall />}

      <ul className="panel-list">
        {tracks.map((suggested, index) => (
          <QueueItem
            key={suggested.id}
            track={suggested}
            isActive={false}
            onSelect={() => playQueue(tracks, index)}
          />
        ))}
      </ul>
    </div>
  );
}

export default SuggestedQueueView;
