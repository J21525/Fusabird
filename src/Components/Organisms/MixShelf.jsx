import { useState } from 'react';
import Shelf from './Shelf.jsx';
import MixCard from '../Molecules/MixCard.jsx';
import { usePlayer } from '../../hooks/usePlayer.js';
import { readText } from '../../i18n/index.js';
import { mapSongToTrack } from '../../utils/mappers.js';

// Auto-generated queues. Songs are only requested when a mix is played (items[].loadSongs),
// so rendering the shelf triggers no extra requests.
function MixShelf({ title, subtitle, items }) {
  const { playShuffled } = usePlayer();
  const [busyId, setBusyId] = useState(null);

  const handlePlay = async (mix) => {
    setBusyId(mix.id);
    try {
      const songs = await mix.loadSongs();
      playShuffled(songs.map(mapSongToTrack));
    } catch (error) {
      console.error('Could not build mix', error);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Shelf title={title} subtitle={subtitle}>
      {items.map((mix) => (
        <MixCard
          key={mix.id}
          title={readText(mix.title)}
          description={readText(mix.description)}
          isLoading={busyId === mix.id}
          onPlay={() => handlePlay(mix)}
        />
      ))}
    </Shelf>
  );
}

export default MixShelf;
