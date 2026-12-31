import SongCard from '../Molecules/songCard.jsx';
import EmptyState from '../Molecules/EmptyState.jsx';

// Responsive card grid (albums, songs or playlists)
function CardGrid({ items, onPlayItem, emptyMessage = 'Nothing to show.' }) {
  if (items.length === 0) return <EmptyState message={emptyMessage} />;

  return (
    <div className="grid-songs">
      {items.map((item) => (
        <SongCard
          key={item.id}
          cover={item.cover}
          title={item.title}
          subtitle={item.subtitle}
          variant={item.variant}
          onPlay={() => onPlayItem?.(item, items)}
          titleTo={item.titleTo}
          artist={item.artist}
          subtitlePrefix={item.subtitlePrefix}
          subtitleSuffix={item.subtitleSuffix}
          album={item.album}
          playlist={item.playlist}
        />
      ))}
    </div>
  );
}

export default CardGrid;
