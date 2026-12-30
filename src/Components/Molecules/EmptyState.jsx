import './EmptyState.css';

// Placeholder for error and empty states. For loading, use LoadingView.
// mood: 'empty' | 'searching' | 'offline' shows the character; without it, only the text
function EmptyState({ message, mood }) {
  if (!mood) return <p className="status-message">{message}</p>;
  return (
    <div className="empty-state" role={mood === 'offline' ? 'alert' : undefined}>
      <img src={`/images/fusa-${mood}.svg`} alt="" width="150" height="150" />
      <p>{message}</p>
    </div>
  );
}

export default EmptyState;
