# Changelog

Versions follow `MAJOR.MINOR.PATCH`:

- **MAJOR**: large or incompatible changes.
- **MINOR**: new or changed features that keep existing installations working.
- **PATCH**: fixes, translations, texts and small usability improvements.

## 3.5.5 - 2026-12-31

Fusa is there when there is nothing to show.

- **Every empty result has its hummingbird**: with a record when there is nothing yet, with a magnifying glass when nothing matches, and asleep when nothing was played. It is in Home, playlists, albums, artists, genres, tracks, favorites, searches, filters, User Activity, Wrapped, lyrics, suggested queue, settings and videos.
- **Home says what happens** when the server has no music or can't be reached. It used to be blank.
- **Add songs from an empty playlist**: *Search songs* and *See recommendations*, in the place of the list. *Add songs* now has both parts, and the recommended songs can be added one by one or all at once.
- An empty playlist gets recommendations from your favorites and your most played songs. In a new account, they are songs of the library at random.
- An artist without full albums no longer shows an empty *Albums* section.

## 3.5.4 - 2026-12-31

- **Filters and order look the same**: the search, the order, its direction, the quick filters, genres and decades have one shape and height, in every list and in *Add songs*. The filters in use are filled with color.
- **A better arrangement**: first the search and the order, then the filters. *Keep this order* is next to the order.

## 3.5.3 - 2026-12-31

Order your playlists in the list itself.

- **Drag a song by its handle**, in the playlist. There is no longer a *Change order* window. With the keyboard, use the up and down arrows on the handle. The new order is saved at once.
- **Move to position**, in the three dots of each song: write the exact number. It can be undone.
- The handles are there when the list is in its own order, without filters. *Move to position* is always there.
- On narrow phones, the heart of each song in your playlists is now only in the three dots and in the swipe to the left, so the name has room.
- Fixed: opening the settings right after typing a search closed them.

## 3.5.2 - 2026-12-31

- **One button fewer in playlists, albums and artists**: the `+` did the same as the three dots, which also have *Play next* and *Add to queue*. Favorites, Tracks and genres keep it, because they have no three dots.

## 3.5.1 - 2026-12-31

Administrators write the profiles of the artists.

- **Edit**, in the page of an artist, only for administrators: photo, banner, logo and gallery from the browser, biography with its source, links and MusicBrainz ID. Uploaded images are used before the ones of the music folder, which isn't changed.
- **Other names** put the music of "AC/DC" and "ACDC" in one page. Removing the name separates them again. The search finds the artist by any of its names.
- **Look for information on the Internet**, in *Administration → Library*. It is off by default. It adds a search to *Edit* that reads MusicBrainz, Wikipedia and Wikimedia Commons, with the license of each text and photo. Only the name of the artist is sent, and nothing is saved before you review it.
- A new photo of an artist is also shown in User Activity and Wrapped.

## 3.5.0 - 2026-12-31

Artist profiles.

- The page of an artist has sections: **Music, Videos, Photos and About**. Only the ones with something are shown, and *Settings → Personalization* can put them at another side.
- **Images from the folder of the artist**, next to `artist.jpg`: `banner`, `logo` and a `gallery` folder. The logo replaces the name at the top.
- **Videos without a song** (interviews, for example) are in the page of their artist, and play with their own sound. The music pauses.
- Other Subsonic apps receive the biography too.

This version changes the database. The previous one is kept as `library.v8.db`.

## 3.4.2 - 2026-12-31

- **Save as playlist**, in the queue: it keeps the songs of the queue, in their order, as a new playlist. It follows the permissions and limits of your account.

## 3.4.1 - 2026-12-31

Playlists that fill themselves.

- **New smart playlist**, in *Playlists*. It has the songs that follow its rules: genre, artist, year, plays, last played, favorite, date added, with video and duration. They can follow all the rules or any of them.
- Choose the order, also at random with a new one every day, and a limit of songs or minutes. The songs are shown while you change the rules.
- **Ready-made examples:** forgotten favorites, new this month and never played.
- **Save as normal playlist** keeps the songs it has now.
- They can be private, shared or public. Other people hear the songs chosen with the plays and favorites of the owner.
- Other Subsonic apps show them too, always up to date, and can't change their songs.
- **Suggested songs** under your playlists: what is heard close to those songs in your server, and songs of the same artists and genres. Nothing is sent outside, and it never says who heard them.

This version changes the database again. If you come from 3.3.12, both changes are made at once.

## 3.4.0 - 2026-12-31

Playlists: who can see them, who can add songs, and how they look.

- **Privacy:** private, shared with the people you choose, or public in the server. Each person can only listen, or also add songs. In a playlist with several people, each song says who added it. Whoever was invited can only remove their own songs.
- **Add songs** in the playlist: search, genre, decade, favorites, and only the ones that aren't there yet.
- **Repeated songs:** *Add to playlist* says when a song is already there, and lets you add only the new ones.
- **Cover:** 1, 4 or 9 album covers, a color or your own image.
- **Description**, and **order**: by hand, or *Keep this order* after sorting by date, artist, plays or any other field.
- **Administration → Playlists** limits the songs per playlist and the playlists per user. They don't apply to administrators.
- **Administration → Users → Permissions** sets who can create playlists, share them or make them public. Everything is allowed until you change it, except for the guest, who can only create them.
- Other Subsonic apps follow the same rules. A playlist shared with you appears there as not public.
- Playlists of other people no longer offer changes that the server rejects.
- **Fixed:** the *Add to playlist* button of the player bar didn't add the song.

This version changes the database. The previous one is kept as `library.v6.db`.

## 3.3.12 - 2026-12-31

- **No more stop button** in the player bar, nor its `X` shortcut. Pause does the same, and *Previous track* goes back to the start of the song.

## 3.3.11 - 2026-12-31

Only administrators download and restore the data of an account.

- **Administration → Users → Data** is new, in every user except the guest. It downloads the history, profile, settings and photos of that account to a file, and restores them, here or in another Fusabird server.
- **Settings → Data** no longer has *Download my data* and *Restore my data*.
- The files saved before still work.
- The plays of songs that aren't in the library are left out when restoring, and the result says how many.
- The file now comes from the server, so it has the whole history and not only the latest 10,000 plays.

## 3.3.10 - 2026-12-31

Choose where the sections of the pages go.

- **Settings → Personalization** is new. It puts the sections above, below, on the left or on the right: the menus of the settings, User Activity, Wrapped, Administration and search, the genres of the home page, the details of albums and the views of now playing.
- **Advanced options** choose a different position for each page.
- With *Original*, every page stays as it was. On narrow screens there is no room at the sides, so left and right go above.
- The period of Wrapped is now at the top of its page, like the sections of the others.

## 3.3.9 - 2026-12-31

Now playing and the settings of the app go together.

- **Settings → Now playing** is new. It has the same options as the settings button of now playing, and changing one changes the other.
- **One font for the lyrics.** Now playing had its own, which hid the one chosen in *Settings → Text*. If you had chosen one there, it is kept for both.
- **The accent color of now playing follows the app** by default, before it was white. You can still choose white, another color, or the one of the cover.
- The options of the video are in both places too.

## 3.3.8 - 2026-12-31

The language changes without reloading the page.

- **Language of the app:** choosing another one changes the texts at once. The music keeps playing, and the page, the scroll and the open windows stay where they were. Dates, numbers and the titles of the home sections change too.
- The same happens when an account with another language signs in or out.

## 3.3.7 - 2026-12-31

Space always plays and pauses.

- **Space** plays or pauses anywhere, unless you are writing. Before, the browser used it to press the last button you had clicked, so the music didn't stop. It works with the settings open too.
- **Tab** no longer moves between the buttons of the page. It still works in forms and in windows such as the settings.
- If you move around with the keyboard, turn it on again in *Settings → Shortcuts → Move around with the keyboard*.

## 3.3.6 - 2026-12-31

Menus that close by pressing anywhere else.

- **The button that opens sideways** (*Play next*, *Add to queue*) closes with its X, by pressing anywhere outside, or when another menu opens. Before, only with the X.
- **Every options menu** shows an X on its button while it is open, *Add to playlist* included.

## 3.3.5 - 2026-12-31

The full-screen button on phones.

- **The player bar on a phone** has the button that opens now playing, next to the queue. Before, only the cover did it, and nothing said so. The cover still works.
- On narrow phones, *Add to playlist* for the song that is playing is in now playing, where the queue button leaves its place free. This keeps the room for the name of the song.

## 3.3.4 - 2026-12-30

The player bar across the whole window, elastic scrolling and the alias.

- **The player bar** takes the whole width, under the menu too, and is in front of everything. The page, the menu and the lists end where it starts, so it never hides the last row.
- **Elastic scrolling:** at the end of a page or a list, it stretches a little and comes back, with the wheel, the touchpad or the finger. It is off when the animations are reduced.
- **The alias is the big name again**, in the profile menu, the sign-in screen, *Administration → Users* and Wrapped. The username is under it, smaller. You still sign in with the username.

## 3.3.3 - 2026-12-30

One option at a time, and nothing over anything else.

- **The queue and the lyrics are in one place.** On the page they are the panel on the right. In now playing they are one of its views, and the player bar no longer repeats their buttons. Opening now playing closes the panel and continues with what it showed.
- The settings of now playing are one more view: choosing another one closes them. On a phone, pressing the icon of the open view returns to the cover.
- Opening a menu, a panel or now playing closes the menu that was open, also with the keyboard.
- The mini video and the notices no longer cover the player bar or the buttons of now playing.

## 3.3.2 - 2026-12-30

The back button closes what is on top first.

- **Back**, on any device: the button or gesture of a phone, the button of the browser, or the keys and buttons of a mouse. If now playing is open, it closes and you stay on the page you were on. Before, the page behind changed and now playing stayed open.
- The same with the settings, and with the queue or the lyrics when they cover the page.
- Opening an album or an artist from the player bar also closes now playing, so you see the page.

## 3.3.1 - 2026-12-30

Now playing on phones, and buttons that fit.

- **Now playing on a phone or a tablet in portrait** shows one thing at a time, over the whole screen: the cover, the queue, the lyrics, the controls... Before, the cover took the screen and the rest was a strip at the bottom. The bar below has the name of the song and the heart, so nothing is there twice.
- With the phone in landscape, the player bar takes one row, and now playing keeps its two columns.
- The buttons fit at any width from 320 px. The queue no longer ends behind the player bar, and what is behind an open panel can't be pressed.
- On touch screens, the options of an album or a playlist are next to its name instead of over the cover.
- The names of the buttons at the right edge are no longer cut off.

## 3.3.0 - 2026-12-30

Fusabird is in English and Spanish.

- **Language:** *Settings → Account → Language of the app*. By default it is the one of the browser. It is kept on the server, so it is the same on every device. The page reloads to change it.
- **Sign-in screen:** administrators choose its language in *Administration → Users*. By default it is also the one of the browser.
- Dates, numbers and plurals follow each language.
- The search of the settings works in the language you use.
- On phones, the options of the *+* button and the filters of the search go to another line when they don't fit.
- What stays in English: this list of changes, the log of the server, and the names in your music files.

**To add a language or correct a text**, follow [this guide](src/i18n/README.md). It takes one file and no programming. GitHub checks that every language has all the texts.

The database doesn't change.

## 3.2.0 - 2026-12-30

The menu, the settings and the administration are in groups, and the settings can be searched.

**Menu**

- **User Activity** joins *Library* (your recent activity) and *My statistics*.
- **Wrapped** has its own entry.
- The totals of the library are now in *Administration → Library*, only for administrators. The server counts them, so they open sooner in large libraries.
- The old addresses, `/library` and `/stats`, open the new page.

**Settings**

- The sections are in three groups: *Your account*, *Look* and *Playing*. The keyboard shortcuts have their own section.
- **Search:** write a word, such as "font", and change the options right there.
- **Restore this section** puts back its original options, and can be undone. *Data → Restore every setting* does it for all of them.

**Administration**

- Its sections are in groups too: *People*, *Content* and *Server*. Each one has its own address, so reloading the page keeps you in it.

**Options of songs, albums, artists and playlists**

- The four menus have the same options in the same order: play, keep, go to and remove.
- New: a menu for artists and for playlists, on their cards and pages. In the menu of a song, *Add to favorites*, *Go to album* and *Go to artist*.
- Artists can be favorites. *Artists → Favorites first* sorts by them.
- *Delete playlist* is now in the options of the playlist, and only its owner sees it.

## 3.1.0 - 2026-12-30

Large videos have a new 720p version, the quality changes without stopping the picture, and administrators can see which videos may play badly.

**Quality**

- New level between the original and the lite version: a `Title.medium.mp4` next to `Title.mp4`, at 720p.
- *Automatic* chooses by view, screen and connection. In the large view, small screens and very slow connections use 720p when it exists.
- *Settings → Video → Video quality* also has *720p*, to use it always.
- When the quality changes, the current one keeps playing until the next is ready.
- If a video can't be played or the connection can't keep up with it, the next lighter version takes over.

**Administration → Videos**

- **Video health** lists the videos that may play badly, and why: codec, color, bit rate, distance between keyframes, position of the index, or a damaged file. Each scan checks the new ones by reading only the start and the index of the file.
- A video without a song suggests the songs with a similar name in *Edit*.

**Creating the versions** (`tools/video-compressor`)

- `make-versions.sh` replaces `make-lite-videos.sh`. It creates the 720p and lite versions, with a keyframe about every second, so jumps are fast. Lite versions you already have are kept.
- It can use the graphics card (`--encoder nvenc`, `qsv`, `vaapi` or `amf`). The processor is still the default.
- `--repair` fixes the videos whose index is at the end, without converting them.
- Videos with less than 30 frames per second keep their own rate.

The database is updated by itself the first time the server starts. The first scan takes a little longer, because it checks every video.

## 3.0.2 - 2026-12-30

Changing the quality or the view of a video no longer leaves it behind the song. Only the web client changes.

- After a change of quality, the video goes straight to the right moment. If you had just moved to another part of the song, it could take up to 10 seconds.
- The last frame stays on screen while another quality loads.
- Moving a video between the large view, the left column and the mini player no longer downloads it again. With *Automatic*, an original that is already playing stays.
- If a video can't be played or was paused by a slow connection, choosing another quality tries again. With *Automatic*, the lite version takes over by itself.
- Large videos: the time each file needs to load is remembered, so jumps in the song aim better.

## 3.0.1 - 2026-12-30

Everything is called Fusabird now, also in Docker, and more videos find their song.

**Videos and songs**

- The guests of an album find their videos. The artist of the song still comes first, and then the artist of the album, for videos in the folder of that album. For example, a song by Ringo Starr in `George Harrison/The Concert for Bangladesh/`.
- A `/` is recognized when the file has `${frac}`, `⅓`, `⁄` or `／` in its place.
- Names that lost a character, such as `ACDC` or `ASAP`, are matched too, if only one video fits.
- With "Artist feat. Other", the videos of the main artist count.
- Titles made only of symbols, such as "÷" and "+", are no longer mistaken for one another.

**The name in Docker**

- The image is `ghcr.io/j21525/fusabird`, and the container, the command and the data volume have the same name. Until 3.0.0 they were called `mixvault`.
- Nothing has to change now: the old image name keeps receiving the 3.x versions. From 4.0.0 only the new one will.
- `MIXVAULT_URL`, for developers, is now `FUSABIRD_URL`.
- Files saved with *Settings → Data → Download my data* in older versions can still be restored.

**To change the name in an existing installation**, run this in the folder of your `docker-compose.yml`. It copies your data to the new volume, and leaves the old volume and a copy of the file as they were:

```
docker compose down
sed -i.bak -e 's/^name: mixvault-server/name: fusabird/' -e 's/^  mixvault:/  fusabird:/' -e 's#j21525/mixvault:[^ ]*#j21525/fusabird:3#' -e 's/container_name: mixvault/container_name: fusabird/' -e 's/- mixvault-data:/- fusabird-data:/' -e 's/^  mixvault-data:/  fusabird-data:/' -e 's/name: mixvault-data/name: fusabird-data/' docker-compose.yml
docker compose create
docker run --rm -v mixvault-data:/from:ro -v fusabird-data:/to alpine cp -a /from/. /to/
docker compose up -d
```

Run it only once, because it would copy the old data again. To go back, run `docker compose down`, replace `docker-compose.yml` with `docker-compose.yml.bak` and start it again. When everything works, `docker volume rm mixvault-data` deletes the old copy.

## 3.0.0 - 2026-12-29

The database stays on SQLite. It was compared with MariaDB using the same queries and up to 50,000 songs, and once both had the improvements below, SQLite was faster in all of them. It also needs no second server, password or extra memory.

**Update from 2.x:** the image in `docker-compose.yml` must be `ghcr.io/j21525/mixvault:3`. The first start updates the database and keeps a copy of the previous one, `library.v4.db`. Versions 2.x can't open the updated database; the README explains [how to go back](https://github.com/J21525/Fusabird/blob/v3.0.0/README.md#updating-from-2x).

**Faster**

- The first scan of a large library no longer gets slower with every song it adds.
- Song lists, favorites, search, random songs and the newest albums, most of all in large libraries. Lyrics are stored apart, so lists no longer read them.

**Fixed**

- A play, a favorite or a playlist change could fail if it was saved at the same moment as a scan. Now it waits for its turn.

## 2.4.3 - 2026-12-29

**New**

- **Quick filters** in the song lists: favorites, not played yet, with video, genre and decade. They can be combined, and each one shows how many songs it would leave.
- The cards of **Statistics** show the first five items and grow to show the rest.
- **Wrapped** has drawings of Fusa, also in the image you can download, and a button to pause the slides.

**Improved**

- On phones, every button is at least 44 pixels. To make room, *Settings* and *Reload data* are in the profile menu, and the now-playing screen opens from the cover.
- In a playlist on a phone, *Remove from this playlist* is in the options of each song.
- Each page has its own name in the browser tab.
- The smallest texts are larger.

**Keyboard and screen readers**

- Songs in the lists and in the queue can be played with the keyboard.
- The arrow keys move through tabs, themes and other groups of options.
- Settings and Wrapped keep the focus inside, and return it when they close.
- Every page has a main heading, and a link to skip to the content.

**Fixed**

- Using the arrow keys on a slider, or Space on a cover, no longer changes the volume or pauses the music too.
- The player shortcuts no longer work behind Settings and Wrapped.

## 2.4.2 - 2026-12-29

**New**

- **Album options**, on every album cover and on its page: shuffle, play next, add to queue, add the whole album to a playlist, and go to the artist. Albums can also be favorites, and *Albums → Favorites first* sorts by them.
- **Song options** in the lists: play next, add to queue and add to playlist.
- Particles when you mark a favorite, remove a song, clear the queue, delete a playlist or add songs.
- On touch screens, swipe a song to the right to play it next. To the left, it becomes a favorite, or leaves the queue if you are there.

**Improved**

- The cover travels from the player bar to the now-playing screen and back. Changing the song or the view moves softly to its side.
- Tabs, pages, menus, panels and the settings come in with a short transition.
- The **Undo** message lasts four seconds, with a ring that shows the time left. It waits while the pointer is on it.
- The buttons to add songs to the queue open from a single round button.
- The heart fills, and the plus, menu, options and close icons turn into each other.
- Menus are no longer cut off by the lists they are in.

**Fixed**

- The *Create* button of the playlist menu can be read in every theme.

All the animations respect *Animations → Reduced*.

## 2.4.1 - 2026-12-29

**New**

- Songs in the queue can be moved: drag them by the handle on the left, or use the up and down arrows while it is selected.
- **Undo**, for seven seconds, after removing a song from the queue, from a playlist or from your favorites, and after clearing the queue.

**Improved**

- The side menu is split into groups: Browse, Yours and Server.
- Sorting a list of songs moves each row to its new place.
- The highlight of the tabs slides to the one you choose, play and pause turn into each other, and the big numbers of the statistics count up. All of it respects *Animations → Reduced*.
- If a favorite can't be saved, a message says so. Before, the heart changed back without an explanation.
- The star icons of the mixes and the suggested queue are now a list with a note.

## 2.4.0 - 2026-12-29

**New**

- The app is now called **Fusabird**, with a new logo, character and fonts. The Docker image, the volume, the commands and the address of the project keep the name `mixvault`, so nothing has to change in your installation.
- Six themes: **Graphite** (the default), Off White, Cobalt, Neon, Butter and Coral. All of them are designed for readable text.
- **OLED black**, in *Settings → Appearance*: a true black background for Graphite, Cobalt and Neon.
- Loading screens with the shape of what is about to appear, and a message when the server takes too long to answer.

**Improved**

- Changing the theme grows from the button you press. It respects *Animations → Reduced*.
- Empty lists, searches without results and connection errors say what to do next.
- Buttons, switches and fields have clearer edges, and buttons respond when pressed.
- Errors and warnings can be read on light themes too.

**Fixed**

- On phones, each song in a list takes a single line again.
- The tabs of the settings are no longer cut off in small windows.

**Changed**

- The old themes become the closest new one: Petrol, Forest and Wine become Graphite; Midnight becomes Cobalt; Light becomes Off White; and Black becomes Graphite with OLED black. Accent and background colors, wallpapers and other settings are kept.

## 2.3.0 - 2026-12-29

**New**

- *Administration → Videos* lists every video, with search and a view of the ones that need attention. **Edit** changes its song, delay, speed and loop, with the song playing over the video.
- A video can be given to a song by hand, whatever their names are.

**Improved**

- The sync of the videos is kept only in the database. The `[offset=…]`, `[rate=…]`, `[loop]`, `[year=…]` and `[album=…]` tags of your file names are copied to it in the first scan, and stop being used afterwards. No file is renamed.
- Renamed and moved videos keep their sync and thumbnail.
- The server matches videos with songs once, after each scan. Before, every browser repeated that work.
- *Reanalyze all* never replaces what you set by hand.

**Fixed**

- Titles written entirely in other scripts, such as Japanese or Cyrillic, are no longer mistaken for one another.

## 2.2.0 - 2026-12-29

**New**

- Your listening history is shared by all your devices: Wrapped, recent activity and the home sections based on what you play are the same everywhere. Plays from other Subsonic apps are included.
- The history each browser already had is added to the server the first time you open the app there, without duplicates. Play counts don't change.
- Playlists played are shared too.

**Improved**

- Plays made without connection reach your history the next time the app is opened.
- *Settings → Data → Restore my data* also saves the plays on the server.

## 2.1.0 - 2026-12-29

**New**

- *Administration → About*: the version that is running, a button to check for updates, the changes of every version and the credits.
- *Administration → Performance*: memory, machine load and space in use, with options to limit audio conversions, their space on disk and how often the library is scanned.
- Maintenance actions: delete converted songs, delete resized covers and optimize the database.

**Improved**

- Audio conversions give way to the other services of the machine by default.
- `docker compose up -d` now looks for a newer image by itself. To get this in an existing installation, add `pull_policy: always` below the `image` line of your `docker-compose.yml`.

## 2.0.2 - 2026-12-29

- Videos no longer stop with a "retry" message because of normal loading or after moving to another part of the song. They only pause when the connection really can't keep up.
- After a jump, the video aims at where the audio will be once it has loaded, instead of falling behind and seeking again and again.
- When the connection can't keep up with a video, its lite version takes over if there is one. Interrupted downloads are retried automatically.
- New `check-videos.sh` in [tools/video-compressor](tools/video-compressor/README.md): lists the videos whose encoding makes them play badly. `make-lite-videos.sh` now runs with low priority and half of the processor cores.

## 2.0.1 - 2026-12-29

- Ready-made Docker image for 64-bit Intel, AMD and ARM: `ghcr.io/j21525/mixvault`. Nothing has to be built or cloned.
- The whole configuration is in `docker-compose.yml`; `.env` is no longer used. See [how to update](https://github.com/J21525/Fusabird/blob/v3.0.0/README.md#updating-from-200).
- The container no longer starts if the music or videos folder doesn't exist, instead of showing an empty library.

## 2.0.0 - 2026-12-28

MixVault is a complete server: a single container, without Navidrome or nginx. The steps to update are in the [README](https://github.com/J21525/Fusabird/blob/v3.0.0/README.md#updating-from-1x).

**Incompatible changes**

- One container, `mixvault`, on port 5068. The web client in front of Navidrome (port 8080) and its nginx configuration are gone. Existing data is kept.
- The web client's API moved from `/navidrome/...` to `/api`, `/auth` and `/rest`. Other Subsonic apps are not affected.
- Accounts are only created in *Administration → Users*. The `mixvault user` command is replaced by `mixvault reset-password`, for existing users.

**New**

- The username is the name shown everywhere. The profile name becomes an optional alias next to it.
- Alias, picture, banner, bio, color, settings and wallpaper are kept on the server and shared by all of a user's devices.
- *Administration → Videos*: video sync and matching for the whole library. Results, manual adjustments and thumbnails are shared by every user; only administrators can change them.
- The profile and video data already in each browser are moved to the server automatically.

## 1.6.1 - 2026-12-28

- Built-in server: guests can no longer change the password of the shared guest account. Administrators still can.

## 1.6.0 - 2026-12-28

- Built-in server: every user can change their own password in *Settings → Account*.
- Removing the quick-access passcode now updates the screen right away.

## 1.5.0 - 2026-12-28

- Built-in server: administrators can create and delete users, set passwords, change roles and scan the library from the new *Administration* page.
- After a scan, the page lists the files that couldn't be read and counts the videos skipped for not being `.mp4`.
- Microsoft Edge no longer shows a second "show password" button.

## 1.4.0 - 2026-12-28

- *Settings → Data* can download your profile, settings, photos, listening history and video adjustments to a file, and restore them in another browser or address. Passwords are never included.

## 1.3.0 - 2026-12-28

- Built-in server: `mixvault import-navidrome` brings users, plays, favorites and playlists from Navidrome without modifying its database. Passwords are not imported.

## 1.2.3 - 2026-12-28

- The built-in server now uses port **5068** by default (it was 4534).

## 1.2.2 - 2026-12-28

- The containers are now called `mixvault` (with Navidrome) and `mixvault-server` (built-in server preview).
- **Before updating**, remove the old container with `docker rm -f navidrome-refurbished`; otherwise it keeps port 8080 busy. It holds no data.
- The preview server uses its own Compose project and a volume named `mixvault-data`. If you already started the preview, it begins with an empty database.

## 1.2.1 - 2026-12-28

- The project is now called **MixVault**: app, documentation, server program and preview container.
- The container used with Navidrome keeps its old name, so updating needs no changes.

## 1.2.0 - 2026-12-28

- **Built-in server (preview)**, written in Rust, in `server/`. It replaces Navidrome and nginx with a single program: library scanner, SQLite database, accounts, streaming, transcoding, covers, music videos and a Subsonic-compatible API. The web client works with it unchanged.
- It only accepts `.mp4` videos, and they require signing in.
- Signing out now closes the session on the built-in server too.
- The installation with Navidrome keeps working exactly as before.

## 1.1.0 - 2026-12-28

- New visual identity: petrol and apricot palette, Archivo typeface (bundled, works offline), new logo, genre tabs, fader-style sliders and a wide play key.
- The sidebar now takes the full height, with the player next to it.
- The previous look is still available as the **Black** theme. The **Light** theme was redrawn to match.
- Album and playlist pages highlight a single main action.
- Fixed a stray horizontal scrollbar in the sidebar.

## 1.0.2 - 2026-12-28

- The video compressor is now a standalone tool in `tools/video-compressor`, with its own documentation.
- Added this changelog.
- Git and Docker now ignore secrets, databases, media folders and personal files.

## 1.0.1

- The whole project is in English: interface, comments and documentation.

## 1.0.0

- First version.
