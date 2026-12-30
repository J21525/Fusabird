import { useState } from 'react';
import Text from '../Components/Atoms/generalText.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import SegmentedControl from '../Components/Molecules/SegmentedControl.jsx';
import TabPanel from '../Components/Molecules/TabPanel.jsx';
import AboutPanel from '../Components/Organisms/AboutPanel.jsx';
import LibraryScanPanel from '../Components/Organisms/LibraryScanPanel.jsx';
import PerformancePanel from '../Components/Organisms/PerformancePanel.jsx';
import UserManager from '../Components/Organisms/UserManager.jsx';
import VideoAdminPanel from '../Components/Organisms/VideoAdminPanel.jsx';
import { useAuth } from '../hooks/useAuth.js';

const TABS = [
  { value: 'users', label: 'Users' },
  { value: 'library', label: 'Library' },
  { value: 'videos', label: 'Videos' },
  { value: 'performance', label: 'Performance' },
  { value: 'about', label: 'About' },
];

// Only for administrators. Hiding it is a courtesy: the server checks the role on every request.
function AdminPage() {
  const { isServerAdmin } = useAuth();
  const [tab, setTab] = useState('users');

  if (!isServerAdmin) return <EmptyState message="Only administrators can open this page." />;

  return (
    <section>
      <div className="page-title">
        <Text text="Administration" variant="section" />
      </div>
      <div className="page-section">
        <SegmentedControl label="Administration sections" options={TABS} value={tab} onChange={setTab} />
      </div>

      <TabPanel value={tab} options={TABS}>
        {tab === 'users' && <UserManager />}
        {tab === 'library' && <LibraryScanPanel />}
        {tab === 'videos' && <VideoAdminPanel />}
        {tab === 'performance' && <PerformancePanel />}
        {tab === 'about' && <AboutPanel />}
      </TabPanel>
    </section>
  );
}

export default AdminPage;
