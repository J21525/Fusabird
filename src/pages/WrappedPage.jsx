import Text from '../Components/Atoms/generalText.jsx';
import WrappedBuilder from '../Components/Organisms/WrappedBuilder.jsx';
import { t } from '../i18n/index.js';

function WrappedPage() {
  return (
    <section>
      <div className="page-title">
        <Text text={t('Wrapped')} variant="page" />
      </div>
      <WrappedBuilder />
    </section>
  );
}

export default WrappedPage;
