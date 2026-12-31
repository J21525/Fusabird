import Skeleton from '../Atoms/generalSkeleton.jsx';
import { t } from '../../i18n/index.js';
import '../Molecules/StatCard.css';

// Placeholder for the statistics page
function StatsSkeleton() {
  return (
    <div className="stats-skeleton" role="status" aria-label={t('Calculating statistics')}>
      <div className="stats-grid">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} shape="block" height={96} />
        ))}
      </div>
      <Skeleton shape="block" height={220} />
      <Skeleton shape="block" height={220} />
    </div>
  );
}

export default StatsSkeleton;
