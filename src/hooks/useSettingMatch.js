import { useContext } from 'react';
import { SettingSearchContext } from '../context/SettingSearchContext.js';
import { matchesSearch } from '../utils/settingSearch.js';

// Whether an option with these texts is part of the search. Everything is when nothing is being searched
export const useSettingMatch = (...texts) => {
  const search = useContext(SettingSearchContext);
  return !search || matchesSearch(search.query, [search.path, ...texts]);
};
