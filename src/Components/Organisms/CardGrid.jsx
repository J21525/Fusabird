import SongCard from '../Molecules/songCard.jsx';
import EmptyState from '../Molecules/EmptyState.jsx';
import { t } from '../../i18n/index.js';

// Responsive card grid (albums, songs or playlists)
function CardGrid({ items, onPlayItem, emptyMessage = t('Nothing to show.') }) {
  if (items.length === 0) return <EmptyState message={emptyMessage} mood="empty" />;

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
          video={item.video}
          previewVideo={item.previewVideo}
        />
      ))}
    </div>
  );
}

export default CardGrid;
