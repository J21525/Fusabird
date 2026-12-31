// Statistics from a list of plays. Each item is a song with its counter:
// { id, title, artist, artistId, album, albumId, genre, year, duration, count, timestamp? }.
// Works for both server data (count = times played) and this app's history (count = 1).

import { formatDate, t } from '../i18n/index.js';

const topEntries = (map, limit) =>
  [...map.values()].sort((a, b) => b.plays - a.plays || b.seconds - a.seconds).slice(0, limit);

const add = (map, key, base, plays, seconds) => {
  if (!key) return;
  const entry = map.get(key) ?? { ...base, plays: 0, seconds: 0 };
  entry.plays += plays;
  entry.seconds += seconds;
  map.set(key, entry);
};

export const summarizePlays = (plays, limit = 10) => {
  const songs = new Map();
  const artists = new Map();
  const albums = new Map();
  const genres = new Map();
  const decades = new Map();
  let totalPlays = 0;
  let totalSeconds = 0;

  plays.forEach((play) => {
    const count = play.count ?? 1;
    const seconds = count * (play.duration ?? 0);
    totalPlays += count;
    totalSeconds += seconds;

    add(songs, play.id, { id: play.id, title: play.title, artist: play.artist, artistId: play.artistId, albumId: play.albumId, album: play.album }, count, seconds);
    add(artists, play.artistId ?? play.artist, { id: play.artistId, name: play.artist }, count, seconds);
    add(albums, play.albumId, { id: play.albumId, name: play.album, artist: play.artist }, count, seconds);
    add(genres, play.genre, { name: play.genre }, count, seconds);
    if (play.year) {
      const decade = Math.floor(play.year / 10) * 10;
      add(decades, decade, { decade }, count, seconds);
    }
  });

  return {
    totalPlays,
    minutes: Math.round(totalSeconds / 60),
    uniqueSongs: songs.size,
    uniqueArtists: artists.size,
    topSongs: topEntries(songs, limit),
    topArtists: topEntries(artists, limit),
    topAlbums: topEntries(albums, limit),
    topGenres: topEntries(genres, limit),
    topDecades: topEntries(decades, limit),
  };
};

const weekdayName = (day) => formatDate(new Date(2026, 0, 4 + day), { weekday: 'long' }); // 4 January 2026 was a Sunday

// Time patterns (dated entries only): most active weekday and hour
export const summarizeHabits = (plays) => {
  const timed = plays.filter((play) => play.timestamp);
  if (timed.length === 0) return null;

  const byWeekday = Array(7).fill(0);
  const byHour = Array(24).fill(0);
  const days = new Set();
  timed.forEach((play) => {
    const date = new Date(play.timestamp);
    byWeekday[date.getDay()] += 1;
    byHour[date.getHours()] += 1;
    days.add(date.toDateString());
  });

  const topWeekday = byWeekday.indexOf(Math.max(...byWeekday));
  const topHour = byHour.indexOf(Math.max(...byHour));
  return { byWeekday, byHour, topWeekdayName: weekdayName(topWeekday), topHour, activeDays: days.size };
};

// Listener profile based on the hour with the most plays
export const listenerPersonality = (topHour) => {
  if (topHour >= 5 && topHour < 9) return { name: t('Early Bird'), text: t('Your music starts before the sun does.') };
  if (topHour >= 9 && topHour < 13) return { name: t('Morning Listener'), text: t('Your mornings have a soundtrack.') };
  if (topHour >= 13 && topHour < 18) return { name: t('Afternoon Listener'), text: t('Afternoons are your musical moment.') };
  if (topHour >= 18 && topHour < 23) return { name: t('Evening Listener'), text: t('When night falls, you turn up the volume.') };
  return { name: t('Night Owl'), text: t('The small hours belong to you and your songs.') };
};

export const formatDuration = (minutes) => {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours >= 48 ? t('{count} days', { count: Math.round(minutes / 144) / 10 }) : `${hours} h ${minutes % 60} min`;
};

// Listening personality, inferred from how plays are distributed (repeating or exploring), the era of the music
// and, when dates are available, the time of day. drawing: the one of Fusa in /images/fusa-*.svg
export const listenerPersona = (summary, habits) => {
  const variety = summary.totalPlays > 0 ? summary.uniqueSongs / summary.totalPlays : 0;
  const [topDecade] = summary.topDecades;
  const currentYear = new Date().getFullYear();

  if (summary.totalPlays >= 20 && variety >= 0.8) {
    return { drawing: 'searching', name: t('The Explorer'), text: t('You rarely repeat: every play is a discovery.') };
  }
  if (summary.totalPlays >= 20 && variety <= 0.35) {
    return { drawing: 'listening', name: t('The Loyalist'), text: t('When you like something, you play it again and again.') };
  }
  if (topDecade && topDecade.decade <= currentYear - 25) {
    return { drawing: 'found', name: t('The Nostalgic'), text: t('Your musical heart lives in another era.') };
  }
  if (habits) {
    const persona = listenerPersonality(habits.topHour);
    return { drawing: habits.topHour >= 5 && habits.topHour < 18 ? 'hello' : 'sleeping', ...persona };
  }
  return { drawing: 'party', name: t('The Balanced Listener'), text: t('A bit of everything, always with good music.') };
};
