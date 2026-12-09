# PRD: Ambient connection

Implement live co-drawing, voice stickers, haptic taps, battery and step sharing, and sleep status for an existing Promptify couple.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no pending or linked home gets `404` on every route in this document. Do not change auth, users, roles, or the home, memory, question, meetup, and milestone rules already specified.

The phone already demonstrates these interactions with local sample data. This document is the server behavior.

## Fit the existing service

Add this behavior to `src/modules/couples`. Follow the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

Do not add Socket.io, Spotify, push notifications, or file storage. Live drawing uses short authenticated polling. Audio bytes are out of scope; a voice sticker stores duration and a waveform only.

## Shared stroke shape

A stroke is `{ "color": "#RRGGBB", "width": 3 | 6 | 12, "points": [{ "x": number, "y": number }] }`.

Cap a stroke at 500 points. Coordinates are `0` through `4000`. Reject anything else with `400`.

## 1. Live co-draw

Co-draw is one shared canvas for the two members. Each person draws on their own phone. The server forwards finished strokes and the latest cursor. Saving the session creates a normal doodle memory.

`POST /api/v1/couples/current/codraw/strokes`

```json
{ "stroke": { "color": "#FF6B6B", "width": 6, "points": [{ "x": 40, "y": 80 }] } }
```

`201` returns `{ "id", "authorId", "stroke", "createdAt" }`. At least one point is required. Either member may post while the home is `pending` or `linked`. Keep the latest 200 strokes for the home. Older strokes remain only if they were saved into a memory.

`PUT /api/v1/couples/current/codraw/cursor`

```json
{ "x": 150, "y": 120, "color": "#A78BFA" }
```

Store one cursor per member. Ignore a cursor update that arrives sooner than 200 ms after that member’s previous cursor. Return `204`.

`GET /api/v1/couples/current/codraw?after=<strokeId>`

```json
{
  "partnerActive": true,
  "partnerCursor": { "x": 150, "y": 120, "color": "#A78BFA" },
  "strokes": []
}
```

`partnerActive` is `true` when the partner’s cursor was updated in the last 15 seconds. `strokes` are strokes by the other member with an id greater than `after`, oldest first, at most 50. Omit `after` to return the latest 50 from the partner. Never return the caller’s own strokes in this list.

`DELETE /api/v1/couples/current/codraw/strokes/{strokeId}` deletes the caller’s latest stroke only. Deleting an older stroke or a partner stroke is `409`.

`DELETE /api/v1/couples/current/codraw` deletes every unsaved co-draw stroke for the home. Either member may clear.

`POST /api/v1/couples/current/codraw/save`

Creates a doodle memory through the existing memory rules. The stroke list is the current unsaved co-draw strokes from both members, in time order. Title is `Co-doodle with {partnerName}`. If there are no strokes, return `400`. After a successful save, delete the unsaved co-draw strokes. The memory then appears in the vault.

The phone keeps drawing with local points and refreshes the partner layer about once a second. Do not require a request per finger move.

## 2. Voice stickers

A sticker is metadata, not an audio file.

`POST /api/v1/couples/current/voice-notes`

```json
{ "durationSec": 7, "waveform": [0.3, 0.6, 0.9] }
```

`durationSec` is `5` through `10`, with one decimal place. `waveform` has `8` to `40` numbers, each `0` through `1`. `201` returns `{ "id", "authorId", "durationSec", "waveform", "createdAt", "memoryId": null }`.

`POST /api/v1/couples/current/voice-notes/{id}/attach`

```json
{ "memoryId": "uuid" }
```

The memory must belong to this home. One sticker per memory. Attaching a second sticker to the same memory, or attaching a sticker that already has a memory, is `409`. The memory author and the sticker author must be the same user.

`GET /api/v1/couples/current/voice-notes/{id}` returns the sticker to either member.

Vault memory responses include `voiceNoteId` when one is attached.

## 3. Thinking-of-you haptic tap

The phone vibrates. The server only records that a pattern was sent so the partner can show it.

Patterns: `heartbeat`, `double_tap`, `gentle_wave`.

`POST /api/v1/couples/current/haptics`

```json
{ "pattern": "heartbeat" }
```

`201` returns `{ "id", "pattern", "createdAt" }`. At most 20 pulses per user per hour. Beyond that, `429`.

`GET /api/v1/couples/current/haptics/incoming`

Returns the newest pulse from the partner in the last 15 seconds that this caller has not acknowledged, or `{ "pulse": null }`.

`POST /api/v1/couples/current/haptics/{id}/ack` marks it seen. A second ack is `204`. Acking the caller’s own pulse is `404`.

## 4. Battery and steps

Each member reports their own phone. The other member can read it only when sharing is on.

`PUT /api/v1/couples/current/telemetry`

```json
{
  "batteryLevel": 14,
  "isCharging": false,
  "stepsToday": 6840,
  "stepGoal": 10000,
  "syncEnabled": true
}
```

`batteryLevel` is an integer `0` through `100`. `stepsToday` is an integer `0` through `200000`. `stepGoal` is an integer `1` through `200000`. This replaces the caller’s row.

`GET /api/v1/couples/current` gains:

```json
{
  "telemetry": {
    "yours": {
      "batteryLevel": 80,
      "isCharging": true,
      "stepsToday": 1200,
      "stepGoal": 10000,
      "syncEnabled": true,
      "updatedAt": "2026-12-08T00:00:00.000Z"
    },
    "partner": {
      "batteryLevel": 14,
      "isCharging": false,
      "stepsToday": 6840,
      "stepGoal": 10000,
      "syncEnabled": true,
      "updatedAt": "2026-12-08T00:00:00.000Z"
    }
  }
}
```

When the partner’s `syncEnabled` is `false`, `partner` is `{ "syncEnabled": false, "batteryLevel": null, "isCharging": null, "stepsToday": null, "stepGoal": null, "updatedAt": null }`. Missing telemetry before the first put is the same null shape with `syncEnabled: false`.

## 5. Sleep and wake

The server does not read phone activity. It stores the status the app sends.

`PUT /api/v1/couples/current/sleep`

```json
{ "status": "sleeping", "autoDetectEnabled": false }
```

`status` is `awake`, `sleeping`, or `good_morning`.

- Changing to `sleeping` sets `lastSleepAt` to now.
- Changing to `good_morning` sets `lastWakeAt` to now.
- `awake` changes status and does not move those timestamps.
- Sending the same status again does not move the timestamps.

`autoDetectEnabled` is stored per member and returned as sent. The server never changes `status` because of it.

`GET /api/v1/couples/current` gains `sleep.yours` and `sleep.partner`, each:

```json
{
  "status": "sleeping",
  "autoDetectEnabled": false,
  "lastSleepAt": "2026-12-07T18:00:00.000Z",
  "lastWakeAt": "2026-12-07T01:00:00.000Z"
}
```

Before the first update, `status` is `awake`, both timestamps are `null`, and `autoDetectEnabled` is `false`.

## Acceptance tests

- A stroke posted by one user appears in the other user’s co-draw poll and does not appear in the author’s poll.
- A cursor older than 15 seconds makes `partnerActive` false.
- Saving co-draw creates one doodle memory containing both members’ strokes and clears the live strokes.
- A voice note shorter than 5 seconds or longer than 10 seconds is `400`.
- A sticker attaches once to the author’s memory and then conflicts.
- The partner receives one haptic pulse and a second incoming read is empty after ack.
- The 21st haptic in an hour is `429`.
- Partner battery numbers are hidden when that member sets `syncEnabled` to false.
- Setting sleep to `sleeping` twice keeps the first `lastSleepAt`.
- A user outside the home gets `404`.

## Do not do

- Do not stream individual finger points.
- Do not store audio, photos, or vibration files.
- Do not infer steps, battery, or sleep from a device API.
- Do not add a push provider.
