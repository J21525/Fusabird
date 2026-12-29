import Skeleton from '../Atoms/generalSkeleton.jsx';
import '../Molecules/LoginSkeleton.css';

// Form skeleton shown while credentials are being verified
function LoginSkeleton({ message = 'Checking credentials…' }) {
  return (
    <div className="login-skeleton" role="status" aria-live="polite">
      <Skeleton shape="block" width={96} height={96} />
      <Skeleton width="55%" height={18} />
      <div className="login-skeleton-fields">
        <Skeleton shape="block" width="100%" height={46} />
        <Skeleton shape="block" width="100%" height={46} />
      </div>
      <Skeleton shape="block" width="100%" height={44} />
      <p className="login-skeleton-message">{message}</p>
    </div>
  );
}

export default LoginSkeleton;
