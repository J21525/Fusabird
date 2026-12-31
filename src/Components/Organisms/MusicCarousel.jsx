import Shelf from './Shelf.jsx';
import SongCard from '../Molecules/songCard.jsx';

function MusicCarousel({ title, subtitle, songs, onPlayItem }) {
  return (
    <Shelf title={title} subtitle={subtitle}>
      {songs.map((item) => (
        <SongCard
          key={item.id}
          cover={item.cover}
          title={item.title}
          subtitle={item.subtitle}
          variant={item.variant}
          onPlay={() => onPlayItem?.(item, songs)}
          titleTo={item.titleTo}
          artist={item.artist}
          subtitlePrefix={item.subtitlePrefix}
          subtitleSuffix={item.subtitleSuffix}
          album={item.album}
          playlist={item.playlist}
          track={item.track}
          video={item.video}
          previewVideo={item.previewVideo}
        />
      ))}
    </Shelf>
  );
}

export default MusicCarousel;
