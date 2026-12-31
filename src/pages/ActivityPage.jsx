import { useSearchParams } from 'react-router-dom';
import Text from '../Components/Atoms/generalText.jsx';
import SegmentedControl from '../Components/Molecules/SegmentedControl.jsx';
import TabPanel from '../Components/Molecules/TabPanel.jsx';
import RecentActivityView from '../Components/Organisms/RecentActivityView.jsx';
import UserStatsView from '../Components/Organisms/UserStatsView.jsx';
import { localized, t } from '../i18n/index.js';

const VIEWS = localized(() => [
  { value: 'recent', label: t('Recent activity') },
  { value: 'statistics', label: t('My statistics') },
]);

// What the user listened to last, and their statistics. The view is in the address, so it survives a reload
function ActivityPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const view = searchParams.get('view') === 'statistics' ? 'statistics' : 'recent';
  const setView = (next) => setSearchParams(next === 'recent' ? {} : { view: next }, { replace: true });

  return (
    <section>
      <div className="page-title">
        <Text text={t('User Activity')} variant="page" />
      </div>
      <div className="page-section">
        <SegmentedControl label={t('Activity view')} options={VIEWS} value={view} onChange={setView} />
      </div>

      <TabPanel value={view} options={VIEWS}>
        {view === 'recent' ? <RecentActivityView /> : <UserStatsView />}
      </TabPanel>
    </section>
  );
}

export default ActivityPage;
