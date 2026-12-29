import '../Atoms/generalSkeleton.css';

// Shimmering placeholder for data that hasn't loaded yet.
// shape: line | block | circle
function Skeleton({ shape = 'line', width, height, className = '' }) {
  return (
    <span
      className={`skeleton skeleton-${shape} ${className}`.trim()}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}

export default Skeleton;
