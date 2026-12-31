// Texts of the interface. The code is written in English, and each file in this folder has the translation of every text,
// with the English one as its key. A text without a translation is shown in English.
//
// The language is loaded before the rest of the app (see main.jsx), and it can change while the app is open, without
// reloading the page (see utils/language.js). AppShell renders everything again, and nothing else changes: the music, the
// scroll and what is open stay. Two places keep texts, and both follow the language:
//  - the options created when their module loads, which go inside localized();
//  - what the React compiler keeps between renders (see compilerRuntime.js).

const files = import.meta.glob('./*.json', { import: 'default' });

export const LANGUAGES = ['en', ...Object.keys(files).map((path) => path.slice(2, -5))].sort();

export let language = 'en';
export let locale = 'en'; // with the region of the browser when it has one, such as "es-MX", for dates and numbers
let texts = {};
let wantedLanguage = null; // the last one requested, in case two of them load at the same time
const listeners = new Set();
const refreshers = [];
let pluralRules = new Intl.PluralRules('en');

// Read once: a browser can change them while the page is open, and that must not reload it
const browserLanguages = [...navigator.languages];

const base = (tag) => tag.toLowerCase().split('-')[0];

// setting: a language of the list, or anything else to use the one of the browser
export const resolveLanguage = (setting) =>
  LANGUAGES.includes(setting) ? setting : (browserLanguages.map(base).find((code) => LANGUAGES.includes(code)) ?? 'en');

export const loadLanguage = async (setting) => {
  const wanted = resolveLanguage(setting);
  wantedLanguage = wanted;
  if (wanted === language && document.documentElement.lang === wanted) return;
  let loaded = {};
  if (wanted !== 'en') {
    try {
      loaded = await files[`./${wanted}.json`]();
    } catch (error) {
      console.error('The language could not be loaded', error);
      return; // the one in use stays
    }
  }
  if (wantedLanguage !== wanted) return;
  texts = loaded;
  language = wanted;
  locale = browserLanguages.find((tag) => base(tag) === language) ?? language;
  pluralRules = new Intl.PluralRules(language);
  document.documentElement.lang = language;
  refreshers.forEach((refresh) => refresh());
  listeners.forEach((listener) => listener());
};

export const subscribeLanguage = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const getLanguage = () => language;

const isPlain = (value) => Array.isArray(value) || (value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype);

const refreshInPlace = (target, source) => {
  Object.keys(source).forEach((key) => {
    if (target[key] === source[key]) return;
    if (isPlain(target[key]) && isPlain(source[key])) refreshInPlace(target[key], source[key]);
    else target[key] = source[key];
  });
};

// Options with texts that are created when their module loads: localized(() => [{ value: 'sm', label: t('Small') }]).
// When the language changes they are created again inside the same objects, so whoever has them sees the new texts.
export const localized = (create) => {
  const value = create();
  refreshers.push(() => refreshInPlace(value, create()));
  return value;
};

// Name of a language, written in that language
export const languageName = (code) => {
  const name = new Intl.DisplayNames([code], { type: 'language' }).of(code);
  return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
};

export const formatNumber = (value, options) => value.toLocaleString(locale, options);
export const formatDate = (value, options) => new Date(value).toLocaleString(locale, options);

const fill = (text, values) =>
  values
    ? text.replace(/\{(\w+)\}/g, (placeholder, name) => {
        const value = values[name];
        if (value === undefined) return placeholder;
        return typeof value === 'number' ? formatNumber(value) : String(value);
      })
    : text;

// t('Play {name}', { name }). Numbers get the format of the language, so years go as text.
// What follows "||" only tells apart texts that are equal in English: t('None||playlist').
export const t = (text, values) => fill(texts[text] || text.split('||')[0], values);

// plural(3, '{count} song', '{count} songs'). The second text is the key in the language files.
export const plural = (count, one, other, values) => {
  const forms = texts[other];
  const text = forms?.[pluralRules.select(count)] || forms?.other || (count === 1 ? one : other).split('||')[0];
  return fill(text, { count, ...values });
};

// For a text that is saved or compared in English and translated later with t()
export const mark = (text) => text;

// A text, or a function that returns it. Functions are for the texts kept in the cache of requested data
export const readText = (text) => (typeof text === 'function' ? text() : text);
