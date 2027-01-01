import { language, t } from '../i18n/index.js';

// Information about an artist from MusicBrainz, Wikipedia and Wikimedia Commons. Only the browser of an administrator
// asks for it, when they press the button, and only the name of the artist leaves it. Nothing is saved from here.

const MUSICBRAINZ = 'https://musicbrainz.org/ws/2/artist';
const MUSICBRAINZ_GAP_MS = 1100; // it accepts one request per second
const TIMEOUT_MS = 15_000;
const PHOTO_WIDTH = 1280;

const SITES = {
  'bandcamp.com': 'Bandcamp',
  'discogs.com': 'Discogs',
  'facebook.com': 'Facebook',
  'instagram.com': 'Instagram',
  'soundcloud.com': 'SoundCloud',
  'twitter.com': 'X',
  'x.com': 'X',
  'youtube.com': 'YouTube',
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const getJson = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error(`${new URL(url).hostname}: ${response.status}`);
  return response.json();
};

let nextAt = 0;
const askMusicBrainz = async (path) => {
  const attempt = async () => {
    const delay = nextAt - Date.now();
    nextAt = Math.max(Date.now(), nextAt) + MUSICBRAINZ_GAP_MS;
    if (delay > 0) await wait(delay);
    return getJson(`${MUSICBRAINZ}${path}`);
  };
  // It also answers with an error while it's busy
  return attempt().catch(async () => {
    await wait(MUSICBRAINZ_GAP_MS);
    return attempt();
  });
};

const askWiki = (host, params) =>
  getJson(`https://${host}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params })}`);

// [{ id, name, details }]: several artists can have the same name
export const searchArtist = async (name) => {
  const phrase = name.replace(/["\\]/g, ' ');
  const params = new URLSearchParams({ query: `artist:"${phrase}" OR alias:"${phrase}"`, fmt: 'json', limit: '6' });
  const { artists = [] } = await askMusicBrainz(`?${params}`);
  return artists.map((artist) => ({
    id: artist.id,
    name: artist.name,
    details: [artist.disambiguation, artist.area?.name, artist['life-span']?.begin?.slice(0, 4)].filter(Boolean).join(' · '),
  }));
};

const linksOf = (relations) => {
  const links = new Map();
  for (const { type, ended, url } of relations) {
    if (ended || !/^https?:/.test(url?.resource)) continue;
    const host = new URL(url.resource).hostname.replace(/^www\./, '');
    const site = Object.keys(SITES).find((known) => host === known || host.endsWith(`.${known}`));
    const label = type === 'official homepage' ? t('Official site') : SITES[site];
    if (label && !links.has(label)) links.set(label, { label, url: url.resource });
  }
  return [...links.values()];
};

const getBiography = async (sitelinks) => {
  const code = [language, 'en'].find((candidate) => sitelinks?.[`${candidate}wiki`]);
  if (!code) return {};
  const host = `${code}.wikipedia.org`;
  const { title } = sitelinks[`${code}wiki`];
  const { query } = await askWiki(host, { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', redirects: '1', titles: title });
  const bio = query.pages[0]?.extract?.replace(/[ \t]{2,}/g, ' ').trim();
  if (!bio) return {};
  return { bio, bioSource: `https://${host}/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`, bioCredit: 'Wikipedia, CC BY-SA 4.0' };
};

const getPhoto = async (file) => {
  const { query } = await askWiki('commons.wikimedia.org', {
    action: 'query',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: String(PHOTO_WIDTH),
    iiextmetadatafilter: 'Artist|LicenseShortName',
    titles: `File:${file}`,
  });
  const info = query.pages[0]?.imageinfo?.[0];
  if (!info) return null;
  // The author comes as HTML
  const author = new DOMParser().parseFromString(info.extmetadata?.Artist?.value ?? '', 'text/html').body.textContent.trim();
  const page = info.descriptionurl;
  const credit = [author.replace(/\s+/g, ' ').slice(0, 80), info.extmetadata?.LicenseShortName?.value, 'Wikimedia Commons'].filter(Boolean).join(', ');
  return { url: info.thumburl ?? info.url, credit: credit.length + page.length < 299 ? `${credit} ${page}` : credit };
};

// { musicBrainzId, links, bio?, bioSource?, bioCredit?, photo: { url, credit } | null }
export const lookUpArtist = async (musicBrainzId) => {
  const { relations = [] } = await askMusicBrainz(`/${musicBrainzId}?inc=url-rels&fmt=json`);
  const found = { musicBrainzId, links: linksOf(relations), photo: null };
  const entityId = relations.find(({ type }) => type === 'wikidata')?.url.resource.split('/').at(-1);
  if (!entityId) return found;

  const { entities } = await askWiki('www.wikidata.org', { action: 'wbgetentities', ids: entityId, props: 'sitelinks|claims' });
  const entity = entities?.[entityId];
  const file = entity?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
  // One can fail without losing the other
  const [biography, photo] = await Promise.all([
    getBiography(entity?.sitelinks).catch(() => ({})),
    file ? getPhoto(file).catch(() => null) : null,
  ]);
  return { ...found, ...biography, photo };
};

export const downloadPhoto = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error(`photo: ${response.status}`);
  return response.blob();
};
