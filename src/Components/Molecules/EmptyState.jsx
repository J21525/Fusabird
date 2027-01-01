import './EmptyState.css';

// What is shown in the place of a list, or of an error. For loading, use LoadingView.
// mood: the pose of the character (public/images/fusa-*.svg); without it, only the text.
//   empty: nothing yet. searching: nothing matches. sleeping: nothing was played. listening: nothing for this song.
//   found: nothing to fix. offline: an error
// isSmall: for windows and panels. children: what can be done about it
function EmptyState({ message, mood, isSmall = false, children }) {
  if (!mood) return <p className="status-message">{message}</p>;
  const side = isSmall ? 96 : 150;
  return (
    <div className={`empty-state${isSmall ? ' is-small' : ''}`} role={mood === 'offline' ? 'alert' : 'status'}>
      <img src={`/images/fusa-${mood}.svg`} alt="" width={side} height={side} />
      <p>{message}</p>
      {children && <div className="empty-state-actions">{children}</div>}
    </div>
  );
}

export default EmptyState;
