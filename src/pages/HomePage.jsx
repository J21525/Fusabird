import GenreChips from './GenreChips.jsx';
import Text from '../Components/Atoms/generalText.jsx';
import HomeFeed from '../Components/Organisms/HomeFeed.jsx';

function HomePage() {
  return (
    <>
      <Text text="Home" variant="hidden-page" />
      <GenreChips />
      <HomeFeed />
    </>
  );
}

export default HomePage;
