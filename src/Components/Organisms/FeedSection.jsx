import MusicCarousel from './MusicCarousel.jsx';
import QuickPicks from './QuickPicks.jsx';
import ArtistShelf from './ArtistShelf.jsx';
import MixShelf from './MixShelf.jsx';
import FeedSkeleton from '../Molecules/FeedSkeleton.jsx';
import { useRemoteData } from '../../hooks/useRemoteData.js';

// Feed section. Loads its data only when mounted and hides itself when there is nothing to show.
function FeedSection({ section, onPlayItem, onPlayAll }) {
  const { data, error, isLoading } = useRemoteData(section.load, null);

  if (isLoading) return <FeedSkeleton />;
  if (error) {
    console.error(`Feed section "${section.id}" failed`, error);
    return null;
  }
  if (!data || data.items.length === 0) return null;

  switch (section.kind) {
    case 'quickPicks':
      return (
        <QuickPicks
          title={data.title}
          subtitle={data.subtitle}
          songs={data.items}
          onPlayItem={onPlayItem}
          onPlayAll={onPlayAll}
        />
      );
    case 'artists':
      return <ArtistShelf title={data.title} subtitle={data.subtitle} items={data.items} />;
    case 'mixes':
      return <MixShelf title={data.title} subtitle={data.subtitle} items={data.items} />;
    default:
      return (
        <MusicCarousel
          title={data.title}
          subtitle={data.subtitle}
          songs={data.items}
          onPlayItem={onPlayItem}
        />
      );
  }
}

export default FeedSection;
