import '../Molecules/EmptyState.css';

// Placeholder for loading, error and empty states
function EmptyState({ message }) {
  return <p className="status-message">{message}</p>;
}

export default EmptyState;
