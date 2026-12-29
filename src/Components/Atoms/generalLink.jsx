import { Link } from 'react-router-dom';
import '../Atoms/generalLink.css';

// variant "song" renders as a title (shares the Text styles); anything else is an inline link.
function TextLink({ text, to, variant = 'secondary', onClick }) {
  const link = (
    <Link to={to} className="text-link" onClick={onClick}>
      {text}
    </Link>
  );
  if (variant === 'song') return <h3 className="title-song">{link}</h3>;
  return link;
}

export default TextLink;
