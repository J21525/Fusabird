import Input from '../Atoms/generalInput.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import { t } from '../../i18n/index.js';
import '../Molecules/SearchBar.css';

function SearchBar({ value, onChange, onSubmit }) {
  const handleSubmit = (event) => {
    event.preventDefault();
    onSubmit?.();
  };

  return (
    <form className="search-container" role="search" onSubmit={handleSubmit}>
      <span className="search-icon">
        <Icon name="search" size={20} />
      </span>
      <Input
        placeholder={t('Search songs, albums, artists or playlists')}
        label={t('Search')}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <IconButton
          icon="close"
          label={t('Clear search')}
          size={18}
          onClick={() => onChange('')}
        />
      )}
    </form>
  );
}

export default SearchBar;
