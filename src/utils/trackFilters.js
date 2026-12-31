import { decadeLabel } from '../config/mixCatalog.js';
import { locale, localized, t } from '../i18n/index.js';

export const NO_FILTERS = { favorite: false, unplayed: false, video: false, genre: '', decade: '' };

const decadeOf = (song) => (song.year ? Math.floor(song.year / 10) * 10 : null);

// tools: { isFavorite, findVideoFor }
const TESTS = {
  favorite: (song, value, tools) => tools.isFavorite(song),
  unplayed: (song) => !song.playCount,
  video: (song, value, tools) => Boolean(tools.findVideoFor(song)),
  genre: (song, value) => song.genre === value,
  decade: (song, value) => decadeOf(song) === Number(value),
};

const CHIPS = localized(() => [
  { key: 'favorite', label: t('Favorites') },
  { key: 'unplayed', label: t('Not played yet') },
  { key: 'video', label: t('With video') },
]);

// except: a filter to leave out, to know what choosing another value of it would show
export const matchesFilters = (song, filters, tools, except) =>
  Object.keys(TESTS).every((key) => key === except || !filters[key] || TESTS[key](song, filters[key], tools));

const countBy = (songs, getValue) => {
  const counts = new Map();
  songs.forEach((song) => {
    const value = getValue(song);
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  });
  return counts;
};

// What the filter bar shows. Each number is what would be listed with the other filters still on.
export const describeFilters = (songs, filters, tools) => {
  const others = (key) => songs.filter((song) => matchesFilters(song, filters, tools, key));
  const toOptions = (key, getValue, getLabel, compare) => {
    const all = [...countBy(songs, getValue).keys()].sort(compare);
    if (all.length < 2) return [];
    const counts = countBy(others(key), getValue);
    return all.map((value) => ({ value: String(value), label: `${getLabel(value)} (${(counts.get(value) ?? 0).toLocaleString(locale)})` }));
  };
  return {
    chips: CHIPS.filter(({ key }) => key !== 'video' || filters.video || songs.some((song) => TESTS.video(song, true, tools))).map(
      ({ key, label }) => ({ key, label, count: others(key).filter((song) => TESTS[key](song, true, tools)).length }),
    ),
    genres: toOptions('genre', (song) => song.genre, String, (a, b) => a.localeCompare(b)),
    decades: toOptions('decade', decadeOf, decadeLabel, (a, b) => b - a),
  };
};
