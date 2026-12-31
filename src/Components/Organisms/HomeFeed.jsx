import { useState } from 'react';
import FeedSection from './FeedSection.jsx';
import InfiniteSentinel from '../Molecules/InfiniteSentinel.jsx';
import Button from '../Atoms/generalbutton.jsx';
import Text from '../Atoms/generalText.jsx';
import {
  FEED_SECTION_BY_ID,
  FIXED_FEED_SECTIONS,
  loadFeedOrder,
} from '../../config/feedSections.js';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { usePlayer } from '../../hooks/usePlayer.js';
import { useSettings } from '../../hooks/useSettings.js';
import { useReloadData } from '../../hooks/useReloadData.js';
import { t } from '../../i18n/index.js';
import '../Organisms/HomeFeed.css';

// The four fixed sections render upfront; the rest are added while scrolling
const INITIAL_SECTIONS = FIXED_FEED_SECTIONS.length;
const SECTIONS_PER_BATCH = 2;

// Infinite feed: starts with a few sections and adds more as the end of the page approaches.
// Each one requests its data on mount.
function HomeFeed() {
  const [visibleCount, setVisibleCount] = useState(INITIAL_SECTIONS);
  const { playItem, playQueue } = usePlayer();
  const { settings } = useSettings();
  const { reload, isReloading } = useReloadData();

  // Fixed sections first, then the rest in an order that changes on every reload
  const { data: dynamicOrder } = useRemoteData(loadFeedOrder, null);
  const sections = [
    ...FIXED_FEED_SECTIONS,
    ...(dynamicOrder ?? []).map((id) => FEED_SECTION_BY_ID[id]).filter(Boolean),
  ];

  const hasMore = visibleCount < sections.length;
  const showMore = () =>
    setVisibleCount((count) => Math.min(count + SECTIONS_PER_BATCH, sections.length));

  const handlePlayAll = (cards) => playQueue(cards.map((card) => card.track));

  return (
    <div className="home-feed">
      {sections.slice(0, visibleCount).map((section) => (
        <FeedSection
          key={section.id}
          section={section}
          onPlayItem={playItem}
          onPlayAll={handlePlayAll}
        />
      ))}

      <InfiniteSentinel hasMore={hasMore} onVisible={showMore} />

      {!hasMore && (
        <div className="home-feed-end">
          <Text text={t("You've reached the end of your recommendations.")} />
          {settings.useCache && (
            <Button
              text={isReloading ? t('Reloading...') : t('Reload recommendations')}
              variant="secondary"
              icon="refresh"
              disabled={isReloading}
              onClick={reload}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default HomeFeed;
