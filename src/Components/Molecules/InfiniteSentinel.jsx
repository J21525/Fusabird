import { useEffect, useRef } from 'react';

// Invisible marker at the end of a list: more items are requested as it approaches the viewport.
function InfiniteSentinel({ hasMore, onVisible }) {
  const ref = useRef(null);

  useEffect(() => {
    const node = ref.current;
    if (!hasMore || !node) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) onVisible();
      },
      { rootMargin: '500px 0px' }, // start loading slightly before the end is reached
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, onVisible]);

  if (!hasMore) return null;
  return <div ref={ref} className="infinite-sentinel" aria-hidden="true" style={{ height: 1 }} />;
}

export default InfiniteSentinel;
