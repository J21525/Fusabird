import '../Atoms/generalText.css'

function Text({ text, variant = 'secondary', children }) {
  if (variant == 'section') 
    return <h2 className="title-section">{text}</h2>;
  if (variant == 'song') 
    return <h3 className="title-song">{text}</h3>;
  if (variant == 'main')
    return <h1 className="title-main">{text}</h1>; // Detail page heading
  if (variant == 'label')
    return <span className="text-label">{text}</span>; // Small uppercase label (e.g. ALBUM)
  if (variant == 'menu') 
    return <span className="text-menu">{text}</span>;
  return <p className="text-secondary">{children ?? text}</p>;
}

export default Text; 