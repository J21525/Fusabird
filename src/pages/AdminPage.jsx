import { useSearchParams } from 'react-router-dom';
import Text from '../Components/Atoms/generalText.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import SectionLayout from '../Components/Molecules/SectionLayout.jsx';
import AboutPanel from '../Components/Organisms/AboutPanel.jsx';
import LibraryScanPanel from '../Components/Organisms/LibraryScanPanel.jsx';
import PerformancePanel from '../Components/Organisms/PerformancePanel.jsx';
import UserManager from '../Components/Organisms/UserManager.jsx';
import VideoAdminPanel from '../Components/Organisms/VideoAdminPanel.jsx';
import { useAuth } from '../hooks/useAuth.js';

const GROUPS = [
  { title: 'People', items: [{ value: 'users', label: 'Users' }] },
  {
    title: 'Content',
    items: [
      { value: 'library', label: 'Library' },
      { value: 'videos', label: 'Videos' },
    ],
  },
  {
    title: 'Server',
    items: [
      { value: 'performance', label: 'Performance' },
      { value: 'about', label: 'About' },
    ],
  },
];

const PANELS = {
  users: UserManager,
  library: LibraryScanPanel,
  videos: VideoAdminPanel,
  performance: PerformancePanel,
  about: AboutPanel,
};

// Only for administrators. Hiding it is a courtesy: the server checks the role on every request.
function AdminPage() {
  const { isServerAdmin } = useAuth();
  // The section is in the address, so it survives a reload
  const [searchParams, setSearchParams] = useSearchParams();
  const asked = searchParams.get('section');
  const section = Object.hasOwn(PANELS, asked) ? asked : 'users';
  const Panel = PANELS[section];

  if (!isServerAdmin) return <EmptyState message="Only administrators can open this page." />;

  return (
    <section>
      <div className="page-title">
        <Text text="Administration" variant="page" />
      </div>
      <SectionLayout
        label="Administration sections"
        groups={GROUPS}
        value={section}
        onChange={(next) => setSearchParams({ section: next }, { replace: true })}
      >
        <Panel />
      </SectionLayout>
    </section>
  );
}

export default AdminPage;
