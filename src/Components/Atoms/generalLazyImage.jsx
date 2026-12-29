import { useEffect, useState } from 'react';
import { useInView } from '../../hooks/useInView.js';
import { getCachedCoverUrl, isCoverUrl } from '../../services/coverCache.js';
import '../Atoms/generalLazyImage.css';

// Image that isn't downloaded until it's about to scroll into view; a skeleton holds its place meanwhile.
// Navidrome covers go through the local cache (services/coverCache.js), so each one is downloaded once.
function LazyImage({ src, alt = '', className = '' }) {
  const [setNode, isSeen] = useInView();
  const [resolved, setResolved] = useState({ source: null, url: null });
  const [loadedSrc, setLoadedSrc] = useState(null);

  const needsCache = Boolean(src) && isCoverUrl(src);

  useEffect(() => {
    if (!isSeen || !needsCache) return undefined;
    let cancelled = false;
    getCachedCoverUrl(src).then((url) => {
      if (!cancelled) setResolved({ source: src, url });
    });
    return () => {
      cancelled = true;
    };
  }, [isSeen, needsCache, src]);

  const finalSrc = needsCache ? (resolved.source === src ? resolved.url : null) : src;

  if (!isSeen || !finalSrc) {
    return <span ref={setNode} className={`lazy-image-placeholder ${className}`.trim()} aria-hidden="true" />;
  }

  return (
    <img
      className={`${className} lazy-image${loadedSrc === finalSrc ? ' is-loaded' : ''}`.trim()}
      src={finalSrc}
      alt={alt}
      decoding="async"
      onLoad={() => setLoadedSrc(finalSrc)}
      onError={() => setLoadedSrc(finalSrc)}
    />
  );
}

export default LazyImage;
