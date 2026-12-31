import { useNavigate } from 'react-router-dom';
import GenresBar from '../Components/Molecules/GenresBar.jsx';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { getGenres } from '../services/musicService.js';
import { t } from '../i18n/index.js';

const MAX_CHIPS = 24; // the genres with the most songs

// Genre bar. A chip opens its genre; pressing the active one goes back home.
function GenreChips({ activeGenre = null }) {
  const navigate = useNavigate();
  const { data: genres } = useRemoteData(getGenres, null);

  const chips = (genres ?? []).slice(0, MAX_CHIPS).map((genre) => ({ id: genre.value, label: genre.value }));
  // Include the open genre even when it isn't among the most popular
  if (activeGenre && !chips.some((chip) => chip.id === activeGenre)) {
    chips.unshift({ id: activeGenre, label: activeGenre });
  }

  return (
    <GenresBar
      chips={chips}
      activeId={activeGenre}
      ariaLabel={t('Genres')}
      onSelect={(genre) => navigate(genre ? `/genre/${encodeURIComponent(genre)}` : '/')}
    />
  );
}

export default GenreChips;
