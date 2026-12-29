import { useEffect, useState } from 'react';

// Reports when an element first approaches the viewport, and stays true afterwards.
// Clipping by scroll containers (carousels, lists) is respected, so items outside their box don't count as visible.
export const useInView = (rootMargin = '200px') => {
  const [node, setNode] = useState(null);
  const [isSeen, setIsSeen] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (!node || isSeen) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setIsSeen(true);
      },
      { rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, isSeen, rootMargin]);

  return [setNode, isSeen];
};
