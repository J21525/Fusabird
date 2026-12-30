import { APP_NAME_PARTS } from '../../config/appInfo.js';
import './BrandMark.css';

// Logo and name of the app
function BrandMark() {
  const [first, second] = APP_NAME_PARTS;
  return (
    <>
      <img className="brand-mark" src="/images/logo.svg" alt="" width="36" height="36" />
      <span className="text-logo">
        {first}
        <span>{second}</span>
      </span>
    </>
  );
}

export default BrandMark;
