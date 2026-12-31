import Skeleton from '../Atoms/generalSkeleton.jsx';
import { t } from '../../i18n/index.js';
import './LoadingView.css';

const CARDS = Array.from({ length: 12 }, (_, index) => index);
const ROWS = Array.from({ length: 8 }, (_, index) => index);

const Cards = () => (
  <div className="loading-cards">
    {CARDS.map((index) => (
      <div key={index}>
        <Skeleton shape="block" />
        <Skeleton width="80%" />
        <Skeleton width="50%" height={12} />
      </div>
    ))}
  </div>
);

const Rows = () => (
  <div className="loading-rows">
    {ROWS.map((index) => (
      <div key={index}>
        <Skeleton shape="block" />
        <span className="loading-text">
          <Skeleton width={`${60 - (index % 3) * 12}%`} />
          <Skeleton width={`${34 - (index % 2) * 10}%`} height={12} />
        </span>
      </div>
    ))}
  </div>
);

// Placeholder with the shape of what is loading, so the content doesn't jump when it arrives.
// shape: cards | rows | detail (cover, title and songs)
function LoadingView({ shape = 'rows', label = t('Loading') }) {
  return (
    <div className="loading-view" role="status" aria-label={label}>
      {shape === 'detail' && (
        <div className="loading-detail">
          <Skeleton shape="block" />
          <span className="loading-text">
            <Skeleton width={80} />
            <Skeleton width="70%" height={40} />
            <Skeleton width="40%" />
          </span>
        </div>
      )}
      {shape === 'cards' ? <Cards /> : <Rows />}
    </div>
  );
}

export default LoadingView;
