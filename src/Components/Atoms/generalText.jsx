import { useEffect } from 'react';
import { APP_NAME } from '../../config/appInfo.js';
import '../Atoms/generalText.css'

// Main heading of a page. It is also the name of the browser tab.
function PageHeading({ text, className }) {
  useEffect(() => {
    document.title = `${text} · ${APP_NAME}`;
    return () => {
      document.title = APP_NAME;
    };
  }, [text]);
  return <h1 className={className}>{text}</h1>;
}

function Text({ text, variant = 'secondary', children }) {
  if (variant == 'section') 
    return <h2 className="title-section">{text}</h2>;
  if (variant == 'song') 
    return <h3 className="title-song">{text}</h3>;
  if (variant == 'main')
    return <PageHeading text={text} className="title-main" />; // Detail page heading
  if (variant == 'page')
    return <PageHeading text={text} className="title-section" />; // Heading of the other pages
  if (variant == 'hidden-page')
    return <PageHeading text={text} className="visually-hidden" />; // Page without a visible heading
  if (variant == 'label')
    return <span className="text-label">{text}</span>; // Small uppercase label (e.g. ALBUM)
  if (variant == 'menu') 
    return <span className="text-menu">{text}</span>;
  return <p className="text-secondary">{children ?? text}</p>;
}

export default Text; 