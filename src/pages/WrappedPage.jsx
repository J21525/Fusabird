import Text from '../Components/Atoms/generalText.jsx';
import WrappedBuilder from '../Components/Organisms/WrappedBuilder.jsx';

function WrappedPage() {
  return (
    <section>
      <div className="page-title">
        <Text text="Wrapped" variant="page" />
      </div>
      <WrappedBuilder />
    </section>
  );
}

export default WrappedPage;
