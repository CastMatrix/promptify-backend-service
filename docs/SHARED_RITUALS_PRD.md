# PRD: Shared rituals

Implement the couple’s companion, date jar, weekly trivia, time capsules, and shared playlist for an existing Promptify couple.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Pending homes cannot use these routes; the partner has to join first. Do not change auth or the home rules already specified.

The phone shows these with sample data, including a fake 84% score and a hardcoded song. The server must not copy those placeholders. Scores, growth, and playlist counts come from stored actions.

## Fit the existing service

Add this behavior to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

No Spotify API, no file upload, and no external calendar. Photo and video capsules store text until file storage exists.

## 1. Companion

One companion per linked home, created on the first read. Defaults:

- `name`: `Miso`
- `species`: `sprout_cat`
- `xp`: `0`
- `level`: `1`
- `streakDays`: `0`
- `healthState`: `happy`

`GET /api/v1/couples/current/companion`

```json
{
  "name": "Miso",
  "species": "sprout_cat",
  "level": 4,
  "xp": 40,
  "streakDays": 18,
  "healthState": "thriving",
  "userCheckedInToday": false,
  "partnerCheckedInToday": false
}
```

`userCheckedInToday` and `partnerCheckedInToday` are computed for the caller’s UTC date. `level` is `max(1, floor(xp / 25) + 1)`.

`POST /api/v1/couples/current/companion/check-in` checks in the caller for today.

- A second check-in on the same UTC date is `409`.
- The caller’s check-in adds `20` xp.
- When the second member checks in that UTC date, and health is not `wilting`, add `1` to `streakDays` and set health to `thriving`.
- When only one member has checked in, and health is not `wilting`, set health to `happy`.
- A check-in does not change `wilting`.

If the latest check-in date for the couple is before yesterday UTC, the next GET sets `healthState` to `wilting` and does not increase the streak. Do this in the read use case, not in a scheduler.

`POST /api/v1/couples/current/companion/revive` sets health to `thriving` when both members have checked in today, otherwise `happy`. It does not add xp. Reviving when health is not `wilting` is `409`.

`PATCH /api/v1/couples/current/companion`

```json
{ "name": "Miso", "species": "bonsai_fox" }
```

`name` is 1 to 24 characters. `species` is `sprout_cat` or `bonsai_fox`. Either member may rename the shared companion. The client must not send xp, level, streak, or health.

Stage labels are a client concern: level 1–2 Sprout, 3 Leaf, 4 Bloom, 5 and above Grove.

## 2. Date jar

`GET /api/v1/couples/current/date-jar?category=movie|restaurant|trip`

Omit `category` to return every item, newest first. Each item:

```json
{
  "id": "uuid",
  "title": "Filter coffee and a shared dosa",
  "category": "restaurant",
  "addedByUserId": "uuid",
  "addedByName": "Diya",
  "completed": false,
  "isTonight": false
}
```

`POST /api/v1/couples/current/date-jar`

```json
{ "title": "Rainy-day film at home", "category": "movie" }
```

`title` is 1 to 80 characters. Category is `movie`, `restaurant`, or `trip`. The author is the caller. `201`.

`PATCH /api/v1/couples/current/date-jar/{id}`

```json
{ "completed": true }
```

Either member may toggle `completed`. Unknown id on this home is `404`.

The wheel spin happens on the phone over the list from GET. The server does not pick a random row.

`POST /api/v1/couples/current/date-jar/{id}/tonight` sets that item `completed: true` and `isTonight: true`, and clears `isTonight` on the couple’s other items. One tonight item per home.

## 3. Weekly trivia

A week is a UTC week, numbered from `2026-01-05` as week 1. Each week has three prompts from a seeded catalog of at least 30. When the catalog wraps, start again.

A prompt has a question and three options. It does not have a universal correct answer. Each member first submits what is true for themselves. Each member then guesses which option the partner chose. The guess request must not receive the partner’s private answer.

`GET /api/v1/couples/current/trivia`

Before the caller has guessed a question:

```json
{
  "weekNumber": 12,
  "compatibilityScore": null,
  "questions": [
    {
      "id": "uuid",
      "prompt": "What do I hum while making tea?",
      "options": ["An old film song", "Nothing", "The kettle itself"],
      "selfAnswerIndex": null,
      "guessIndex": null,
      "revealed": false
    }
  ]
}
```

`PUT /api/v1/couples/current/trivia/{questionId}/self`

```json
{ "optionIndex": 0 }
```

This is private. A second self answer for that question and user is `409`. `optionIndex` must be `0`, `1`, or `2`.

`PUT /api/v1/couples/current/trivia/{questionId}/guess`

```json
{ "optionIndex": 0 }
```

Allowed only after the caller has a self answer and the partner has a self answer. Otherwise `409` with a message that the partner has not answered yet. A second guess is `409`.

After a guess, that question in GET includes `revealed: true`, `guessIndex`, `matched: true|false`, and `partnerAnswerIndex`. Unrevealed questions still omit `partnerAnswerIndex`.

`compatibilityScore` is `null` until the caller has at least one guess. Then it is `round(matches / guesses * 100)` for this caller and this week.

`POST /api/v1/couples/current/trivia/replay` deletes this caller’s self answers and guesses for the current week only. It does not delete the partner’s private answers. The next self answer starts the week again for the caller.

## 4. Time capsules

A capsule is a note from one member to the other. The author can open and edit it at any time. It stays closed for the partner until `unlockAt`. After that instant, the partner can read it and still cannot edit it.

`GET /api/v1/couples/current/time-capsules`

Newest first. Each item includes `authorId`. `daysRemaining` is the whole UTC days from now until `unlockAt`, minimum `0`. `isUnlocked` is `unlockAt <= now`. That flag is about the partner, not the author.

The author’s own item always includes `previewText`, before and after `unlockAt`. The partner’s copy includes `previewText` only when `isUnlocked` is `true`. While it is sealed for the partner, omit `previewText`.

Author, before the date:

```json
{
  "id": "uuid",
  "authorId": "uuid",
  "title": "Anniversary letter",
  "unlockDateLabel": "Anniversary",
  "unlockAt": "2027-01-19T00:00:00.000Z",
  "daysRemaining": 42,
  "mediaType": "letter",
  "isUnlocked": false,
  "previewText": "Open me when we have been us for another year."
}
```

The partner receives the same object without `previewText` until `unlockAt`. After `unlockAt`, both members receive `previewText`.

`POST /api/v1/couples/current/time-capsules`

```json
{
  "title": "Anniversary letter",
  "unlockDateLabel": "Anniversary",
  "unlockAt": "2027-01-19T00:00:00.000Z",
  "mediaType": "letter",
  "previewText": "Open me when we have been us for another year."
}
```

`title` is 1 to 80 characters. `unlockDateLabel` is 1 to 40 characters. `unlockAt` must be in the future. `mediaType` is `letter`, `photo`, or `video`. `previewText` is 1 to 2000 characters. The caller is the author. `201` returns the author’s item, including `previewText`.

`PUT /api/v1/couples/current/time-capsules/{id}`

The body is the same shape as create. Only the author may call it, and they may call it before or after `unlockAt`. On edit, `unlockAt` may be any timestamp: a later time keeps the note closed for the partner, and now or earlier opens it for the partner on the next read. `200` returns the author’s item with the saved note.

The partner’s `PUT` is `409`. A missing capsule, or a caller with no linked home, is `404`.

`GET /api/v1/couples/current/time-capsules/{id}` returns the same shape as a list item for that caller. There is no query flag or admin route that shows the partner a sealed note.

## 5. Now playing and shared playlist

The phone reports the track it wants the partner to see. The server does not call Spotify.

`PUT /api/v1/couples/current/now-playing`

```json
{
  "trackTitle": "Pink + White",
  "artist": "Frank Ocean",
  "albumArtLabel": "Blonde",
  "progressSec": 18,
  "durationSec": 184
}
```

All strings are 1 to 80 characters. `progressSec` and `durationSec` are integers, `durationSec` is `1` through `7200`, and `progressSec` is `0` through `durationSec`. This replaces the caller’s current track. Play and pause of the 30-second preview stay on the phone and are not stored.

`GET /api/v1/couples/current/now-playing` returns the partner’s latest track, or `null` when the partner has never reported one. Include `updatedAt`.

`POST /api/v1/couples/current/playlist`

```json
{
  "trackTitle": "Pink + White",
  "artist": "Frank Ocean",
  "albumArtLabel": "Blonde"
}
```

`201` adds one row for the couple. The same `trackTitle` and `artist`, case-insensitive, already on the couple playlist is `409`.

`GET /api/v1/couples/current/playlist` returns `{ "count": 7, "items": [] }` newest first. Each item has `id`, `trackTitle`, `artist`, `albumArtLabel`, `addedByUserId`, and `createdAt`.

`addedToSharedPlaylist` is `true` for a now-playing track when that title and artist are already on the playlist. The client can label the button from that boolean. Do not store a separate flag that can drift from the playlist.

## Acceptance tests

- The second check-in of a UTC day adds 20 xp only on the first check-in and adds one streak day only when both have checked in.
- A check-in does not clear `wilting`. Revive clears it.
- A date marked tonight is the only item with `isTonight: true`.
- Trivia GET hides `partnerAnswerIndex` until that caller has guessed.
- A guess before the partner’s self answer is `409`.
- Before `unlockAt`, the author’s GET contains `previewText` and the partner’s GET omits it. After `unlockAt`, the partner’s GET contains it.
- The author’s `PUT` before `unlockAt` changes the note. The partner’s `PUT` is `409`.
- An author edit that sets `unlockAt` to now makes the partner’s next GET include the note.
- Adding the same song title and artist twice is `409`, and the playlist count stays unchanged.
- A user outside the linked home gets `404`.

## Do not do

- Do not let the client set xp, level, streak, or health directly.
- Do not return a sample compatibility score before any guess.
- Do not call Spotify or store audio.
- Do not reveal a sealed capsule body to the partner through a query flag or admin route. The author always receives their own note.
