// Moods and regions for the home mixes.
// The server stores neither, so they are inferred from each song's genre: every entry lists keywords that are
// looked up in the genres present in the library. A mix only shows up when at least one genre matches.
// To add one, append an entry to MOODS or REGIONS.

import { localized, t } from '../i18n/index.js';

export const MOODS = localized(() => [
  { id: 'relax', label: t('Chill'), description: t('To slow things down'), keywords: ['ambient', 'chill', 'lounge', 'downtempo', 'new age', 'acoustic', 'bossa', 'lo-fi', 'lofi', 'easy listening', 'soft'] },
  { id: 'energy', label: t('Energy'), description: t('To get you moving'), keywords: ['rock', 'punk', 'metal', 'hardcore', 'techno', 'house', 'trance', 'drum and bass', 'dance', 'electro'] },
  { id: 'happy', label: t('Happy'), description: t('Good vibes guaranteed'), keywords: ['pop', 'disco', 'funk', 'reggae', 'ska', 'samba', 'salsa', 'party', 'swing'] },
  { id: 'melancholy', label: t('Melancholy'), description: t('To feel a little more'), keywords: ['blues', 'ballad', 'balada', 'sad', 'folk', 'singer-songwriter', 'slowcore', 'shoegaze', 'emo', 'soul'] },
  { id: 'focus', label: t('Focus'), description: t('No lyrics to distract you'), keywords: ['classical', 'clasica', 'instrumental', 'piano', 'post-rock', 'jazz', 'soundtrack', 'score', 'ambient'] },
  { id: 'romantic', label: t('Romantic'), description: t('For two'), keywords: ['romantic', 'romantica', 'bolero', 'balada', 'ballad', 'r&b', 'rnb', 'soul', 'love'] },
  { id: 'party', label: t('Party'), description: t('To dance to'), keywords: ['reggaeton', 'dance', 'electro', 'house', 'latin', 'cumbia', 'salsa', 'merengue', 'disco', 'club', 'bachata'] },
]);

export const REGIONS = localized(() => [
  { id: 'latin-america', label: t('Latin America'), description: t('Rhythms of the continent'), keywords: ['latin', 'latino', 'salsa', 'reggaeton', 'bachata', 'cumbia', 'merengue', 'bolero', 'tango', 'bossa', 'samba', 'mpb', 'mariachi', 'ranchera', 'norteno', 'vallenato', 'tropical'] },
  { id: 'caribbean', label: t('Caribbean'), description: t('Sun, reggae and more'), keywords: ['reggae', 'dancehall', 'ska', 'soca', 'calypso', 'dub', 'rocksteady'] },
  { id: 'usa', label: t('United States'), description: t('From country to hip-hop'), keywords: ['country', 'blues', 'bluegrass', 'americana', 'gospel', 'motown', 'hip hop', 'hip-hop', 'rap'] },
  { id: 'europe', label: t('Europe'), description: t('From fado to eurodance'), keywords: ['flamenco', 'fado', 'chanson', 'schlager', 'eurodance', 'italo', 'celtic', 'polka', 'europop', 'french', 'german', 'italian'] },
  { id: 'asia', label: t('Asia'), description: t('Asian pop and tradition'), keywords: ['k-pop', 'kpop', 'j-pop', 'jpop', 'j-rock', 'city pop', 'c-pop', 'anime', 'bollywood', 'indian', 'enka', 'mandopop', 'cantopop', 'asian'] },
  { id: 'africa-middle-east', label: t('Africa and the Middle East'), description: t('Rhythms of the desert and the savanna'), keywords: ['afrobeat', 'afropop', 'afro', 'highlife', 'soukous', 'african', 'arabic', 'arab', 'rai', 'gnawa', 'desert blues'] },
]);

const normalize = (text) =>
  String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

// Library genre names that match any of the keywords
export const matchGenreNames = (genreNames, keywords) => {
  const wanted = keywords.map(normalize);
  return genreNames.filter((name) => {
    const normalized = normalize(name);
    return wanted.some((keyword) => normalized.includes(keyword));
  });
};

export const decadeLabel = (decade) => t('{decade}s', { decade: String(decade) });
