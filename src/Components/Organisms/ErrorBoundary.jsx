import { Component } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import { t } from '../../i18n/index.js';
import '../Atoms/generalText.css';
import './ErrorBoundary.css';

// Catches render errors, which would otherwise unmount the whole tree and leave a blank screen.
// Must be a class: React has no hook equivalent for error boundaries.
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Render error:', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="error-screen" role="alert">
        <img src="/images/fusa-offline.svg" alt="" width="150" height="150" />
        <h1 className="title-section">{t('The app stopped because of an error')}</h1>
        <p>{t('Your music and your data are safe. Reload the page to continue.')}</p>
        <pre>{String(error?.message ?? error)}</pre>
        <Button text={t('Reload the page')} variant="primary" icon="refresh" onClick={() => window.location.reload()} />
      </div>
    );
  }
}

export default ErrorBoundary;
