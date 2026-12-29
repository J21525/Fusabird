// Home feed catalog. Sections are added as the user scrolls, each one based on a different signal
// (listening history, artists, genres, automatic queues...).
//
// Each section has:
//   id    unique identifier
//   kind  how it is rendered: 'quickPicks' | 'carousel' | 'artists' | 'mixes'
//   load  async function returning { title, subtitle?, items }. It is defined at module level so its result
//         can be cached. Sections with no items are not rendered.
//
// Order:
//   - FIXED_FEED_SECTIONS always come first, in this order.
//   - DYNAMIC_FEED_SECTIONS are shuffled on every load. Their data is randomized too (base album, genres,
//     decade...), so reloading always changes something.
//
// To add a section, append it to either list.

import {
  getAlbumList,
  getArtistPage,
  getArtists,
  getPlaylists,
  getRandomSongs,
  getSimilarSongs,
  getSongsByGenre,
  searchSongs,
} from '../services/musicService.js';
import {
  loadGenres,
  loadRecentlyPlayedSongs,
  loadShuffled,
  loadShuffledTopSongs,
  loadYearCounts,
  loadRecentAlbums,
  loadShuffledDecades,
  loadShuffledGenreNames,
  loadShuffledRecentAlbums,
  loadStarredSongs,
  loadTopSongs,
} from '../services/libraryData.js';
import { getSongCoverUrl, mapAlbumToCard, mapPlaylistToCard, mapSongToCard } from '../utils/mappers.js';
import { shuffleArray } from '../utils/shuffle.js';
import { getVideoIndex } from '../services/musicVideoService.js';
import { resolveVideoSong } from '../services/videoSongResolver.js';
import { findVideo } from '../utils/musicVideoMatching.js';
import { readStoredSettings } from '../utils/settingsStorage.js';
import { historySince, rankHistorySongs } from '../utils/listeningHistory.js';
import { MOODS, REGIONS, decadeLabel, matchGenreNames } from './mixCatalog.js';

const SECTION_SIZE = 20;
const EMPTY = { title: '', items: [] };

const songGenre = (song) => song.genre ?? song.genres?.[0]?.name ?? null;

const uniqueById = (songs) => {
  const seen = new Set();
  return songs.filter((song) => !seen.has(song.id) && seen.add(song.id));
};

/* Data derived from listening habits */

// Genres by play count; falls back to the largest genres in the library when there is no history
const loadTopGenreNames = async () => {
  const topSongs = await loadTopSongs();
  const totals = new Map();
  topSongs.forEach((song) => {
    const genre = songGenre(song);
    if (genre) totals.set(genre, (totals.get(genre) ?? 0) + Math.max(song.playCount ?? 1, 1));
  });
  const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  if (ranked.length >= 3) return ranked;

  const genres = await loadGenres();
  return [...ranked, ...genres.map((genre) => genre.value).filter((name) => !ranked.includes(name))];
};

const rankArtists = (songs) => {
  const totals = new Map();
  songs.forEach((song) => {
    if (!song.artistId) return;
    const entry = totals.get(song.artistId) ?? { id: song.artistId, name: song.artist, plays: 0 };
    entry.plays += song.playCount ?? 0;
    totals.set(song.artistId, entry);
  });
  return [...totals.values()].sort((a, b) => b.plays - a.plays);
};

/* Section factories */

const albumsSection = (id, title, fetchAlbums) => ({
  id,
  kind: 'carousel',
  load: async () => ({ title, items: (await fetchAlbums()).map(mapAlbumToCard) }),
});

// Albums in the same genre as a recently played one.
// Each section takes a different base album from the shuffled order.
const becauseYouListened = (index) => ({
  id: `because-${index}`,
  kind: 'carousel',
  load: async () => {
    const shuffledRecent = await loadShuffledRecentAlbums();
    const base = shuffledRecent[index];
    if (!base) return EMPTY;

    const related = base.genre
      ? await getAlbumList('byGenre', SECTION_SIZE * 3, 0, { genre: base.genre })
      : await getAlbumList('random', SECTION_SIZE);

    return {
      title: `Because you listened to “${base.name}”`,
      subtitle: base.genre ? `More ${base.genre}` : undefined,
      items: shuffleArray(related.filter((album) => album.id !== base.id))
        .slice(0, SECTION_SIZE)
        .map(mapAlbumToCard),
    };
  },
});

// Genre spotlight: each section takes a different genre from the shuffled order
const genreSpotlight = (index) => ({
  id: `genre-${index}`,
  kind: 'carousel',
  load: async () => {
    const genre = (await loadShuffledGenreNames(await loadTopGenreNames()))[index];
    if (!genre) return EMPTY;
    const albums = await getAlbumList('byGenre', SECTION_SIZE * 3, 0, { genre });
    return {
      title: `Best of ${genre}`,
      items: shuffleArray(albums).slice(0, SECTION_SIZE).map(mapAlbumToCard),
    };
  },
});

const DISCOVERY_TITLES = ['Discover something new', 'Something different', 'Hidden gems in your library', 'Surprise me'];
const discovery = (index) =>
  albumsSection(`discovery-${index}`, DISCOVERY_TITLES[index % DISCOVERY_TITLES.length], () =>
    getAlbumList('random', SECTION_SIZE),
  );


/* Mixes by year, decade, mood and region */

const MIX_SONGS = 80;

// Random songs between two years (Navidrome filters by fromYear / toYear)
const yearMixItem = (fromYear, toYear, title, description) => ({
  id: `years-${fromYear}-${toYear}`,
  title,
  description,
  loadSongs: () => getRandomSongs(MIX_SONGS, { fromYear, toYear }),
});

// Blends up to 4 random genres matching a mood or region, 50 songs from each
const genresMixItem = (entry, genreNames, kindLabel) => {
  const picked = shuffleArray(genreNames).slice(0, 4);
  return {
    id: `${kindLabel}-${entry.id}`,
    title: `${entry.label} mix`,
    description: `${entry.description} · ${picked.slice(0, 3).join(', ')}`,
    loadSongs: async () => {
      const lists = await Promise.all(picked.map((genre) => getSongsByGenre(genre, 50).catch(() => [])));
      return uniqueById(shuffleArray(lists.flat())).slice(0, 100);
    },
  };
};

// Builds a mix section from a catalog (MOODS or REGIONS), keeping only entries the library can fill
const catalogMixes = (id, title, subtitle, catalog, kindLabel) => ({
  id,
  kind: 'mixes',
  load: async () => {
    const genreNames = (await loadGenres()).map((genre) => genre.value);
    const items = shuffleArray(catalog)
      .map((entry) => ({ entry, matches: matchGenreNames(genreNames, entry.keywords) }))
      .filter(({ matches }) => matches.length > 0)
      .slice(0, 5)
      .map(({ entry, matches }) => genresMixItem(entry, matches, kindLabel));
    return { title, subtitle, items };
  },
});


/* Recaps, current picks, similar songs, covers, live performances and mood */

const songCards = (songs, size = SECTION_SIZE) => songs.slice(0, size).map(mapSongToCard);

// Songs whose title matches a regular expression (raw search results are noisy)
const titleMatchSection = (id, title, subtitle, queries, pattern) => ({
  id,
  kind: 'carousel',
  load: async () => {
    const lists = await Promise.all(queries.map((query) => searchSongs(query, 80).catch(() => [])));
    const songs = uniqueById(lists.flat()).filter((song) => pattern.test(song.title ?? '') || pattern.test(song.album ?? ''));
    return { title, subtitle, items: songCards(shuffleArray(songs)) };
  },
});

// Uses Navidrome's similar songs; falls back to the same genre when it has none
const similarTo = (index) => ({
  id: `similar-${index}`,
  kind: 'carousel',
  load: async () => {
    let base = (await loadShuffledTopSongs())[index];
    if (!base) [base] = await getRandomSongs(1);
    if (!base) return EMPTY;

    let songs = await getSimilarSongs(base.id, 40).catch(() => []);
    if (songs.length < 6 && songGenre(base)) {
      songs = await getSongsByGenre(songGenre(base), 60).catch(() => []);
    }
    return {
      title: `Similar to “${base.title}”`,
      subtitle: base.artist,
      items: songCards(shuffleArray(songs.filter((song) => song.id !== base.id))),
    };
  },
});

// Songs from the genres that fit one of the library's moods
const moodSongs = (index) => ({
  id: `mood-songs-${index}`,
  kind: 'carousel',
  load: async () => {
    const genreNames = (await loadGenres()).map((genre) => genre.value);
    const moods = await loadShuffled('moods', MOODS);
    const candidates = moods
      .map((mood) => ({ mood, matches: matchGenreNames(genreNames, mood.keywords) }))
      .filter(({ matches }) => matches.length > 0);
    const pick = candidates[index];
    if (!pick) return EMPTY;

    const lists = await Promise.all(
      shuffleArray(pick.matches).slice(0, 3).map((genre) => getSongsByGenre(genre, 50).catch(() => [])),
    );
    return {
      title: `For your mood: ${pick.mood.label}`,
      subtitle: pick.mood.description,
      items: songCards(shuffleArray(uniqueById(lists.flat()))),
    };
  },
});

// Distance between two hours of the day (23 and 0 are 1 hour apart)
const hourDistance = (first, second) => Math.min(Math.abs(first - second), 24 - Math.abs(first - second));


/* Music videos */
// These sections read the /MusicVideos catalog (Artist / Album folders) and only look up in Navidrome the songs
// of the selected videos. Their cards are wide and show a frame of the video.

const VIDEO_SECTION_SIZE = 12;
const videoMode = () => readStoredSettings().videoMatching;

const videoCard = (song, entry) => ({
  ...mapSongToCard(song),
  variant: 'video',
  cover: getSongCoverUrl(song, 640),
  video: entry,
  previewVideo: true,
});

const cardsFromEntries = async (index, entries) => {
  const songs = await Promise.all(entries.map((entry) => resolveVideoSong(index, entry)));
  return songs.map((song, position) => (song ? videoCard(song, entries[position]) : null)).filter(Boolean);
};

// pickEntries(index) decides which catalog files are shown
const videoSection = (id, title, subtitle, pickEntries) => ({
  id,
  kind: 'carousel',
  load: async () => {
    const index = await getVideoIndex();
    if (!index || index.size === 0) return EMPTY;
    const items = await cardsFromEntries(index, pickEntries(index));
    return items.length > 0 ? { title, subtitle, items } : EMPTY;
  },
});

// Songs in a list that have a video (matched in memory, no extra requests)
const withVideoSection = (id, title, subtitle, loadSongs, minimum = 3) => ({
  id,
  kind: 'carousel',
  load: async () => {
    const index = await getVideoIndex();
    if (!index || index.size === 0) return EMPTY;
    const pairs = (await loadSongs())
      .map((song) => ({ song, entry: findVideo(index, song, videoMode()) }))
      .filter(({ entry }) => entry)
      .slice(0, VIDEO_SECTION_SIZE);
    if (pairs.length < minimum) return EMPTY;
    return { title, subtitle, items: pairs.map(({ song, entry }) => videoCard(song, entry)) };
  },
});

/* Catalog */

// Always first, in this order
export const FIXED_FEED_SECTIONS = [
  {
    id: 'most-listened',
    kind: 'quickPicks',
    load: async () => {
      const top = await loadTopSongs();
      const hasHistory = top.length >= 8;
      const songs = hasHistory ? top.slice(0, 16) : await getRandomSongs(16);
      return {
        title: 'On repeat',
        subtitle: hasHistory
          ? 'Your most played songs'
          : 'No history yet: random songs from your library',
        items: songs.map(mapSongToCard),
      };
    },
  },
  {
    id: 'top-artists',
    kind: 'artists',
    load: async () => {
      const ranked = rankArtists(await loadTopSongs());
      if (ranked.length >= 4) {
        return {
          title: 'Most played artists',
          items: ranked.slice(0, 12).map((entry) => ({
            id: entry.id,
            artist: { id: entry.id, name: entry.name },
            subtitle: `${entry.plays} plays`,
          })),
        };
      }
      // Not enough history: use the artists with the most albums
      const artists = await getArtists();
      const byAlbums = [...artists].sort((a, b) => (b.albumCount ?? 0) - (a.albumCount ?? 0));
      return {
        title: 'Featured artists',
        items: byAlbums.slice(0, 12).map((artist) => ({ id: artist.id, artist })),
      };
    },
  },
  {
    id: 'recommended',
    kind: 'carousel',
    load: async () => {
      // Three random genres out of the top 6, so each reload recommends something different
      const picks = shuffleArray((await loadTopGenreNames()).slice(0, 6)).slice(0, 3);
      const lists = await Promise.all(picks.map((genre) => getSongsByGenre(genre, 60).catch(() => [])));
      const songs = uniqueById(shuffleArray(lists.flat())).slice(0, SECTION_SIZE);
      return {
        title: 'Recommended for you',
        subtitle: picks.length > 0 ? `Based on ${picks.join(', ')}` : undefined,
        items: songs.map(mapSongToCard),
      };
    },
  },
  albumsSection('newest', 'New releases', () => getAlbumList('newest', SECTION_SIZE)),
];

// The rest are shuffled on every load
export const DYNAMIC_FEED_SECTIONS = [
  {
    id: 'quick-picks',
    kind: 'quickPicks',
    load: async () => ({
      title: 'Quick picks',
      subtitle: 'Random songs from your library',
      items: (await getRandomSongs(16)).map(mapSongToCard),
    }),
  },
  becauseYouListened(0),
  becauseYouListened(1),
  becauseYouListened(2),
  {
    id: 'mixes',
    kind: 'mixes',
    load: async () => {
      const [rankedGenres, top, starred] = await Promise.all([
        loadTopGenreNames(),
        loadTopSongs(),
        loadStarredSongs().catch(() => []),
      ]);
      const genres = await loadShuffledGenreNames(rankedGenres);

      const items = [
        {
          id: 'random',
          title: 'Random mix',
          description: 'Random songs from your entire library',
          loadSongs: () => getRandomSongs(60),
        },
      ];
      if (starred.length > 0) {
        items.push({
          id: 'favorites',
          title: 'Favorites mix',
          description: `${starred.length} songs you marked as favorites`,
          loadSongs: loadStarredSongs,
        });
      }
      genres.slice(0, 3).forEach((genre) =>
        items.push({
          id: `genre-${genre}`,
          title: `${genre} mix`,
          description: `Best of ${genre} in your library`,
          loadSongs: () => getSongsByGenre(genre, 100),
        }),
      );
      shuffleArray(rankArtists(top).slice(0, 6))
        .slice(0, 2)
        .forEach((artist) =>
          items.push({
            id: `artist-${artist.id}`,
            title: `${artist.name} mix`,
            description: 'All their music in your library',
            loadSongs: async () => (await getArtistPage(artist.id)).songs,
          }),
        );

      return {
        title: 'Mixes for you',
        subtitle: 'Automatic queues: one click to play them shuffled',
        items,
      };
    },
  },
  videoSection('new-videos', 'New videos', 'The latest additions to your collection', (index) =>
    [...index.entries].sort((a, b) => b.mtime - a.mtime).slice(0, VIDEO_SECTION_SIZE),
  ),
  withVideoSection('popular-videos', 'Popular videos', 'From what you listen to the most', loadTopSongs),
  withVideoSection('favorite-videos', 'Favorites with video', 'Songs you marked as favorites', loadStarredSongs),
  videoSection('random-videos', 'Random videos', 'Something different from your collection', (index) =>
    shuffleArray(index.entries).slice(0, VIDEO_SECTION_SIZE),
  ),
  {
    id: 'artist-videos',
    kind: 'carousel',
    load: async () => {
      const index = await getVideoIndex();
      if (!index || index.size === 0) return EMPTY;
      const byArtist = new Map();
      index.entries.forEach((entry) => byArtist.set(entry.artistKey, [...(byArtist.get(entry.artistKey) ?? []), entry]));
      const [artistEntries] = shuffleArray([...byArtist.values()].filter((list) => list.length >= 2));
      if (!artistEntries) return EMPTY;
      const items = await cardsFromEntries(index, artistEntries.slice(0, VIDEO_SECTION_SIZE));
      return items.length > 0 ? { title: `Videos by ${artistEntries[0].artist}`, subtitle: 'From your collection', items } : EMPTY;
    },
  },
  {
    id: 'recap',
    kind: 'carousel',
    load: async () => {
      const week = historySince(7);
      if (week.length >= 3) {
        const minutes = Math.round(week.reduce((total, entry) => total + entry.d, 0) / 60);
        return {
          title: 'Your weekly recap',
          subtitle: `${week.length} plays · ${minutes} min over the last 7 days`,
          items: songCards(rankHistorySongs(week)),
        };
      }
      // No local history: use the latest plays Navidrome knows about
      return { title: 'Your recent recap', subtitle: 'The last things you listened to', items: songCards(await loadRecentlyPlayedSongs()) };
    },
  },
  {
    id: 'moment',
    kind: 'carousel',
    load: async () => {
      const month = rankHistorySongs(historySince(30));
      if (month.length >= 5) {
        return { title: 'Songs of the moment', subtitle: 'Your most played over the last month', items: songCards(month) };
      }
      const recent = await loadRecentlyPlayedSongs();
      return { title: 'Songs of the moment', subtitle: 'What you listened to recently', items: songCards(recent) };
    },
  },
  {
    id: 'this-hour',
    kind: 'carousel',
    load: async () => {
      const hour = new Date().getHours();
      const matching = historySince(90).filter((entry) => hourDistance(new Date(entry.ts).getHours(), hour) <= 1);
      const ranked = rankHistorySongs(matching);
      if (ranked.length < 4) return EMPTY;
      return {
        title: 'For this time of day',
        subtitle: `What you usually play around ${String(hour).padStart(2, '0')}:00`,
        items: songCards(ranked),
      };
    },
  },
  similarTo(0),
  similarTo(1),
  titleMatchSection('covers-remixes', 'Covers and remixes', 'Alternate versions of your songs', ['remix', 'cover', 'version'], /\b(remix|remixed|cover|covers|version|versión|rework|bootleg|mashup)\b|mix\)/i),
  titleMatchSection('live-performances', 'Live performances', 'Concerts, sessions and live versions', ['live', 'en vivo', 'unplugged'], /\b(live|en vivo|unplugged|concert|concierto|sessions?|mtv)\b/i),
  moodSongs(0),
  moodSongs(1),
  {
    id: 'year-mixes',
    kind: 'mixes',
    load: async () => {
      // Only years the library has music for; 5 different ones are drawn on each reload
      const years = (await loadYearCounts()).filter(([, count]) => count >= 2).map(([year]) => year);
      const items = shuffleArray(years)
        .slice(0, 5)
        .map((year) => yearMixItem(year, year, `${year} mix`, `Random songs from ${year}`));
      return { title: 'Random mixes by year', subtitle: 'A different trip on every reload', items };
    },
  },
  {
    id: 'decade-mixes',
    kind: 'mixes',
    load: async () => {
      const decades = new Set((await loadYearCounts()).map(([year]) => Math.floor(year / 10) * 10));
      const items = shuffleArray([...decades])
        .slice(0, 5)
        .map((decade) => yearMixItem(decade, decade + 9, `${decadeLabel(decade)} mix`, `What was playing between ${decade} and ${decade + 9}`));
      return { title: 'Random mixes by decade', subtitle: 'Every decade, your way', items };
    },
  },
  catalogMixes('mood-mixes', 'Mixes by mood', 'Based on the genres in your library', MOODS, 'mood'),
  catalogMixes('region-mixes', 'Mixes by region', 'Rhythms from around the world', REGIONS, 'region'),
  {
    id: 'rediscover',
    kind: 'carousel',
    load: async () => {
      const starred = await loadStarredSongs().catch(() => []);
      return {
        title: 'Rediscover your favorites',
        items: shuffleArray(starred).slice(0, SECTION_SIZE).map(mapSongToCard),
      };
    },
  },
  genreSpotlight(0),
  genreSpotlight(1),
  genreSpotlight(2),
  albumsSection('frequent', 'Most played', () => getAlbumList('frequent', SECTION_SIZE)),
  {
    id: 'decade',
    kind: 'carousel',
    load: async () => {
      const top = await loadTopSongs();
      const counts = new Map();
      top.forEach((song) => {
        if (!song.year) return;
        const decade = Math.floor(song.year / 10) * 10;
        counts.set(decade, (counts.get(decade) ?? 0) + 1);
      });
      const known = counts.size > 0 ? [...counts.keys()] : [1970, 1980, 1990, 2000, 2010];
      const decade = (await loadShuffledDecades(known))[0];
      const albums = await getAlbumList('byYear', SECTION_SIZE, 0, { fromYear: decade, toYear: decade + 9 });
      return { title: `Music from the ${decade}s`, items: albums.map(mapAlbumToCard) };
    },
  },
  {
    id: 'playlists',
    kind: 'carousel',
    load: async () => ({
      title: 'Your playlists',
      items: shuffleArray(await getPlaylists()).map(mapPlaylistToCard),
    }),
  },
  albumsSection('recent', 'Recently played', async () => (await loadRecentAlbums()).slice(0, 12)),
  discovery(0),
  discovery(1),
  discovery(2),
  discovery(3),
];

export const FEED_SECTION_BY_ID = Object.fromEntries(
  [...FIXED_FEED_SECTIONS, ...DYNAMIC_FEED_SECTIONS].map((section) => [section.id, section]),
);

// Shuffled order of the dynamic sections. It is a regular cached query, so it is
// redrawn on reload along with each section's data.
export const loadFeedOrder = async () => shuffleArray(DYNAMIC_FEED_SECTIONS.map((section) => section.id));
