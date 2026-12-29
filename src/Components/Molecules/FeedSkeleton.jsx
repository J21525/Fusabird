import '../Molecules/FeedSkeleton.css';

// Placeholder for a feed section; reserves its height to avoid layout shift.
function FeedSkeleton() {
  return (
    <div className="feed-skeleton" aria-hidden="true">
      <div className="feed-skeleton-title" />
      <div className="feed-skeleton-row">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="feed-skeleton-card" />
        ))}
      </div>
    </div>
  );
}

export default FeedSkeleton;
