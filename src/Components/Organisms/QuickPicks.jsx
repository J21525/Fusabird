import Shelf from './Shelf.jsx';
import Button from '../Atoms/generalbutton.jsx';
import QuickPickItem from '../Molecules/QuickPickItem.jsx';
import '../Organisms/QuickPicks.css';

// Quick picks: songs in columns of four rows, playable with one click.
// songs: song cards (mapSongToCard)
function QuickPicks({
  title = 'Quick picks',
  subtitle,
  songs = [],
  onPlayItem,
  onPlayAll,
}) {
  return (
    <Shelf
      title={title}
      subtitle={subtitle}
      trackClassName="quick-picks-grid"
      actions={
        <Button
          text="Play all"
          variant="secondary"
          onClick={() => onPlayAll?.(songs)}
        />
      }
    >
      {songs.map((song) => (
        <QuickPickItem
          key={song.id}
          cover={song.cover}
          title={song.title}
          subtitle={song.subtitle}
          onPlay={() => onPlayItem?.(song, songs)}
        />
      ))}
    </Shelf>
  );
}

export default QuickPicks;
