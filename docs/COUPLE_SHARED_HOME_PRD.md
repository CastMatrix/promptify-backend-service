# PRD: Shared couple home

Implement the shared-home logic for Promptify in this repository. Auth, users, roles, sessions, and the HTTP foundation already exist. Do not replace them.

The mobile app at `promptify-mobile-app` already shows this product with sample data on the device. This document is the server behavior that data should come from.

## Outcome

Two authenticated users can link one shared home with an invite code, exchange doodles, snaps, moods, and a daily answer, and keep a private vault of those moments plus a meetup and milestones. Each person sees only the home they belong to.

## Fit the existing service

Follow the current modular monolith:

- New module at `src/modules/couples`, split into domain, application, infrastructure, and presentation.
- Domain code does not import Express, Sequelize, Redis, or HTTP types.
- Controllers validate with Zod, call one use case, and return the existing success envelope from `sendSuccess`.
- Errors use the existing `AppError` types and codes: `VALIDATION_ERROR`, `AUTHENTICATION_ERROR`, `AUTHORIZATION_ERROR`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`.
- Persist with a Sequelize migration under `src/database/migrations`. Register models the same way the identity models are registered.
- Wire the module only in `src/app/container.ts` and `src/app/register-routes.ts`.
- Every route is behind the existing `authenticate` middleware. The caller is `req`’s authenticated user.
- Add the routes to the OpenAPI spec that Swagger already serves.
- Add integration tests with two registered users, in the same style as `tests/integration/auth.test.ts`.

Success responses stay:

```json
{ "success": true, "message": "...", "data": {}, "meta": { "requestId": "...", "pagination": null } }
```

List responses put pagination on `meta.pagination` with `page`, `limit`, `totalItems`, and `totalPages`.

Validation failures stay `400` with `error.details` as `[{ "path": "body.field", "message": "..." }]`.

All new paths live under `/api/v1`.

## Product rules

- A user belongs to at most one home at a time.
- A home has exactly two seats: `creator` and `invited`.
- The creator starts the home and receives a server-generated invite code. The client does not choose the code.
- The code matches `^[A-Z0-9]{3}-[A-Z0-9]{3}$`, for example `K7P-92X`. It is unique among homes that are not `unlinked`.
- The invited user joins by submitting that code. Joining links the home. A code cannot be reused, and a user cannot join their own home.
- Either member can unlink. Unlink sets the home to `unlinked`. Both users can then start or join a different home. Unlink does not delete users or call logout. Logout stays the existing auth API.
- Display names are the existing user `name`. Do not store a second name.
- Days together are computed from `linkedAt` to the current UTC date. Do not store a manually edited day count.
- The partner’s daily answer is hidden until the caller has submitted an answer for that same question.
- A submitted daily answer cannot be edited.
- A micro note on a doodle, snap, or mood is at most 40 characters.
- Mood labels are only `Miss u`, `Busy`, `Sleepy`, and `Eating`, with emoji `🥰`, `💼`, `😴`, and `🍜`.
- A snap in this version is one of three presets, not an uploaded photo: `window` / Window light / `#FFD7B5`, `coffee` / Coffee cup / `#C4A484`, `dusk` / Street at dusk / `#A78BFA`.
- A doodle stroke is `{ id, color, width, points: [{ x, y }] }`. Cap a doodle at 100 strokes and 500 points per stroke. `color` is `#RRGGBB`. `width` is `3`, `6`, or `12`. Coordinates are numbers from `0` through `4000`.
- The partner may set one reaction emoji on a memory. Store the latest reaction only.
- Weather, GPS, WhatsApp, push notifications, camera upload, and live presence sockets are out of scope. Distance is a boolean the members set themselves: apart, with a stored kilometre value, or together.

## Home lifecycle

1. `POST /api/v1/couples` creates a pending home for the caller as `creator`. If the caller already has an active or pending home, return `409 CONFLICT`.
2. The response includes the invite code and an empty doodle list.
3. The creator may `POST /api/v1/couples/current/memories` with a doodle before anyone joins.
4. `POST /api/v1/couples/join` with `{ "code": "K7P-92X" }` links the caller as `invited`. Unknown code is `404`. Already used, unlinked, or the caller’s own code is `409`. A user who already belongs to a home is `409`.
5. After linking, both members read `GET /api/v1/couples/current`.
6. `DELETE /api/v1/couples/current` unlinks. A second delete is `404`.

Rate-limit join attempts with the existing Redis limiter pattern: 10 attempts per 15 minutes per user.

## Current home

`GET /api/v1/couples/current`

```json
{
  "id": "uuid",
  "status": "pending",
  "inviteCode": "K7P-92X",
  "linkedAt": null,
  "togetherDays": 0,
  "you": { "id": "uuid", "name": "Aarav", "role": "creator" },
  "partner": null,
  "presence": { "partnerOnline": false },
  "distance": { "together": false, "kilometers": 340 },
  "moods": {
    "yours": null,
    "partner": null
  },
  "meetup": null
}
```

`inviteCode` is returned only while `status` is `pending`, and only to the creator. After linking, `partner` is `{ id, name, role }` and `togetherDays` is the whole UTC days from `linkedAt`.

`presence.partnerOnline` is `true` when the partner’s `lastSeenAt` is within the last 2 minutes.

`POST /api/v1/couples/current/presence` updates the caller’s `lastSeenAt` to now and returns the same presence object. The mobile app can call this when Today is open.

`PATCH /api/v1/couples/current/distance`

```json
{ "together": false, "kilometers": 340 }
```

`kilometers` is an integer from `0` to `20000`, required when `together` is `false`, and stored as `0` when `together` is `true`. Either member may change it. The value is shared, not per person.

`PUT /api/v1/couples/current/mood`

```json
{ "emoji": "🥰", "label": "Miss u", "note": "Thinking of you" }
```

`note` is optional and at most 40 characters. This replaces the caller’s current mood. It also creates a `mood` memory whose title is `{emoji} {label}` plus ` • {note}` when a note is present.

## Memories

`GET /api/v1/couples/current/memories?kind=doodle|snap|qa|mood&page=1&limit=20`

Default `limit` is 20, maximum 50. Sort by `createdAt` descending. `kind` omitted returns every kind. This is the vault. The mobile filter “All” omits the query; Doodles, Snaps, and Q&A pass `kind`. Moods are included in All and when `kind=mood`.

`POST /api/v1/couples/current/memories`

Doodle:

```json
{
  "kind": "doodle",
  "strokes": [],
  "note": "Good morning"
}
```

At least one stroke is required. Title becomes `Doodle for {partnerName}`, or `Doodle` when the partner has not joined yet.

Snap:

```json
{ "kind": "snap", "snapId": "coffee", "note": "" }
```

Title is the preset label.

Mood is not sent here. Mood uses the mood endpoint above.

Response `201` with the memory:

```json
{
  "id": "uuid",
  "kind": "doodle",
  "title": "Doodle for Diya",
  "createdAt": "2026-12-08T00:00:00.000Z",
  "authorId": "uuid",
  "note": "Good morning",
  "strokes": [],
  "snap": null,
  "reaction": null
}
```

`snap` is `{ "id", "label", "color" }` or `null`.

`POST /api/v1/couples/current/memories/{memoryId}/reaction`

```json
{ "emoji": "❤️" }
```

Only the member who did not author the memory may react. Allowed emoji: `❤️`, `🔥`, `🥰`, `😂`, `😢`. A later reaction replaces the previous one. `409` if the author reacts to their own memory.

## Daily question

Keep a catalog of prompts in a migration seed. Ship at least 30 prompts. The server assigns the next unused prompt when a new question opens. If the catalog is exhausted, cycle from the beginning.

A couple has one active question. The first question is created when the home becomes `linked`.

`GET /api/v1/couples/current/question`

```json
{
  "number": 42,
  "prompt": "What is one tiny everyday habit of mine that secretly makes you smile?",
  "streak": 18,
  "yourAnswer": null,
  "partnerAnswer": null,
  "partnerHasAnswered": true,
  "locked": true
}
```

- `yourAnswer` is the caller’s submitted text, or `null`.
- `partnerAnswer` is `null` while `locked` is `true`.
- `locked` is `true` until the caller submits.
- `partnerHasAnswered` tells the client to show the lock copy. It does not include the partner’s text.
- `streak` is the count of consecutive UTC dates on which both members submitted. It increases by 1 when the second member submits. It resets to 0 when a UTC date ends with only one answer or with none. The date both members complete is counted.

`POST /api/v1/couples/current/question/answers`

```json
{ "answer": "You hum when you make tea." }
```

`answer` is trimmed, 1 to 500 characters. A second submit by the same user is `409`.

On the first successful submit for that question, also create a `qa` memory titled `Daily Question #{number}` whose note is the caller’s answer.

When the second member submits, reveal both answers on later GET calls, increase the streak, and open the next question at the next UTC midnight. Until midnight, GET keeps returning the completed question with `locked: false` and both answers visible to both members. After midnight, GET creates and returns the next question.

## Meetup and milestones

`PUT /api/v1/couples/current/meetup`

```json
{ "title": "Bengaluru trip", "meetupAt": "2026-12-22T18:22:00.000Z" }
```

`title` is 1 to 80 characters. `meetupAt` is a future or present ISO timestamp. Either member may replace the one meetup. There is not a list of meetups.

If the client sends a new calendar date and the same clock time, it sends the full timestamp. The server stores that timestamp as given.

`GET` current home includes:

```json
{ "title": "Bengaluru trip", "meetupAt": "2026-12-22T18:22:00.000Z" }
```

`POST /api/v1/couples/current/milestones`

```json
{ "label": "First visit" }
```

`label` is 1 to 60 characters. Response includes `id`, `label`, and `createdAt`. `GET /api/v1/couples/current/milestones` returns them oldest first. Do not accept a client-supplied day count. The days-together chip is `togetherDays` on the home, not a milestone row.

## Authorization

Every `/couples/current` route returns `404` when the caller has no pending or linked home. Return `404`, not `403`, so one user cannot learn that another home exists.

A pending home is visible to its creator only. The invited user gains access at join.

No list-all-couples route. No admin bypass.

## Acceptance tests

Cover these with integration tests:

- Creator creates a home and receives a unique code.
- Creator can save a doodle before join.
- Second user joins, and both see each other’s name and role.
- Join fails for a wrong code, a used code, and a user who already has a home.
- Partner answer text is absent before the caller submits and present after.
- Second answer submission conflicts.
- A mood update appears as the caller’s mood and as a mood memory.
- A snap outside the three presets is `400`.
- A note of 41 characters is `400`.
- The author cannot react to their own memory. The partner can, and a second reaction replaces it.
- Unlink lets both users create or join a new home.
- A user who is not a member gets `404` on current-home routes.
- Days together is 0 on the link date and increases by whole UTC days.

## Do not do

- Do not change auth, password policy, Google OAuth, user CRUD, or RBAC behavior.
- Do not add Firebase, push tokens, websockets, file upload, or a weather provider.
- Do not invent a second response envelope.
- Do not accept an invite code chosen by the client.
