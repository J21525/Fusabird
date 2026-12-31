import { localized, t } from '../i18n/index.js';

// What a smart playlist can be made of. The server has the same list (server/src/smart.rs).
// value: 'genre' | 'text' | 'number', or nothing if the condition says it all
const NUMBER_OPS = localized(() => [
  { value: 'atLeast', label: t('at least') },
  { value: 'atMost', label: t('at most') },
  { value: 'is', label: t('exactly') },
]);
const DATE_OPS = localized(() => [
  { value: 'within', label: t('in the last') },
  { value: 'notWithin', label: t('not in the last') },
]);

export const RULE_FIELDS = localized(() => ({
  genre: { label: t('Genre'), value: 'genre', ops: [{ value: 'is', label: t('is') }, { value: 'isNot', label: t("isn't") }] },
  artist: {
    label: t('Artist'),
    value: 'text',
    ops: [{ value: 'is', label: t('is') }, { value: 'isNot', label: t("isn't") }, { value: 'contains', label: t('contains') }],
  },
  year: { label: t('Year'), value: 'number', unit: '', ops: NUMBER_OPS },
  plays: { label: t('Plays'), value: 'number', unit: '', ops: NUMBER_OPS },
  lastPlayed: { label: t('Last played'), value: 'number', unit: t('days'), min: 1, ops: DATE_OPS },
  added: { label: t('Date added'), value: 'number', unit: t('days'), min: 1, ops: DATE_OPS },
  duration: { label: t('Duration'), value: 'number', unit: t('minutes'), ops: NUMBER_OPS.slice(0, 2) },
  favorite: { label: t('Favorite'), ops: [{ value: 'yes', label: t('yes') }, { value: 'no', label: t('no') }] },
  video: { label: t('With video'), ops: [{ value: 'yes', label: t('yes') }, { value: 'no', label: t('no') }] },
}));

export const SMART_SORTS = localized(() => [
  { value: 'title', label: t('Title') },
  { value: 'artist', label: t('Artist') },
  { value: 'year', label: t('Year') },
  { value: 'duration', label: t('Duration') },
  { value: 'added', label: t('Date added') },
  { value: 'plays', label: t('Plays') },
  { value: 'lastPlayed', label: t('Last played') },
  { value: 'random', label: t('Random, new every day') },
]);

export const newRule = (field = 'genre') => ({ field, op: RULE_FIELDS[field].ops[0].value, value: '' });

export const EMPTY_SMART = { match: 'all', rules: [{ field: 'genre', op: 'is', value: '' }], sort: 'title', descending: false, songs: 50, minutes: null };

export const SMART_EXAMPLES = localized(() => [
  {
    name: t('Forgotten favorites'),
    smart: { ...EMPTY_SMART, rules: [{ field: 'favorite', op: 'yes', value: '' }, { field: 'lastPlayed', op: 'notWithin', value: 90 }], sort: 'lastPlayed' },
  },
  { name: t('New this month'), smart: { ...EMPTY_SMART, rules: [{ field: 'added', op: 'within', value: 30 }], sort: 'added', descending: true } },
  { name: t('Never played'), smart: { ...EMPTY_SMART, rules: [{ field: 'plays', op: 'atMost', value: 0 }], sort: 'random' } },
]);

// Ready for the server, or null while a value is missing
export const toSmart = (draft) => {
  const rules = draft.rules.map(({ field, op, value }) => {
    if (!RULE_FIELDS[field].value) return { field, op };
    const text = String(value ?? '').trim();
    if (!text) return null;
    return { field, op, value: RULE_FIELDS[field].value === 'number' ? Number(text) : text };
  });
  return rules.length > 0 && rules.every(Boolean) ? { ...draft, rules } : null;
};
