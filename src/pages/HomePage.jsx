import GenreChips from './GenreChips.jsx';
import Text from '../Components/Atoms/generalText.jsx';
import SectionFrame from '../Components/Molecules/SectionFrame.jsx';
import HomeFeed from '../Components/Organisms/HomeFeed.jsx';
import { t } from '../i18n/index.js';

function HomePage() {
  return (
    <>
      <Text text={t('Home')} variant="hidden-page" />
      <SectionFrame page="home" menu={<GenreChips />}>
        <HomeFeed />
      </SectionFrame>
    </>
  );
}

export default HomePage;
