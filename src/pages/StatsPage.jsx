import { useState } from 'react';
import Text from '../Components/Atoms/generalText.jsx';
import SegmentedControl from '../Components/Molecules/SegmentedControl.jsx';
import TabPanel from '../Components/Molecules/TabPanel.jsx';
import UserStatsView from '../Components/Organisms/UserStatsView.jsx';
import LibraryStatsView from '../Components/Organisms/LibraryStatsView.jsx';
import WrappedBuilder from '../Components/Organisms/WrappedBuilder.jsx';

const TABS = [
  { value: 'me', label: 'My statistics' },
  { value: 'library', label: 'Library' },
  { value: 'wrapped', label: 'Wrapped' },
];

function StatsPage() {
  const [tab, setTab] = useState('me');

  return (
    <section>
      <div className="page-title">
        <Text text="Statistics" variant="section" />
      </div>
      <div className="page-section">
        <SegmentedControl label="Statistics type" options={TABS} value={tab} onChange={setTab} />
      </div>

      <TabPanel value={tab} options={TABS}>
        {tab === 'me' && <UserStatsView />}
        {tab === 'library' && <LibraryStatsView />}
        {tab === 'wrapped' && <WrappedBuilder />}
      </TabPanel>
    </section>
  );
}

export default StatsPage;
