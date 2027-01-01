import { useSearchParams } from 'react-router-dom';
import Text from '../Components/Atoms/generalText.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import SectionLayout from '../Components/Molecules/SectionLayout.jsx';
import AboutPanel from '../Components/Organisms/AboutPanel.jsx';
import LibraryScanPanel from '../Components/Organisms/LibraryScanPanel.jsx';
import PerformancePanel from '../Components/Organisms/PerformancePanel.jsx';
import PlaylistLimits from '../Components/Organisms/PlaylistLimits.jsx';
import UserManager from '../Components/Organisms/UserManager.jsx';
import VideoAdminPanel from '../Components/Organisms/VideoAdminPanel.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { localized, t } from '../i18n/index.js';

const GROUPS = localized(() => [
  { title: t('People'), items: [{ value: 'users', label: t('Users') }] },
  {
    title: t('Content'),
    items: [
      { value: 'library', label: t('Library') },
      { value: 'videos', label: t('Videos') },
      { value: 'playlists', label: t('Playlists') },
    ],
  },
  {
    title: t('Server'),
    items: [
      { value: 'performance', label: t('Performance') },
      { value: 'about', label: t('About') },
    ],
  },
]);

const PANELS = {
  users: UserManager,
  library: LibraryScanPanel,
  videos: VideoAdminPanel,
  playlists: PlaylistLimits,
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

  if (!isServerAdmin) return <EmptyState message={t('Only administrators can open this page.')} mood="sleeping" />;

  return (
    <section>
      <div className="page-title">
        <Text text={t('Administration')} variant="page" />
      </div>
      <SectionLayout
        page="admin"
        label={t('Administration sections')}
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
