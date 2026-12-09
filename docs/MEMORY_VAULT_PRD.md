# PRD: Memory vault, recap, and widgets

Implement memory pins, a relationship recap, throwbacks, widget themes, a keepsake reservation, and a three-slot widget stack for an existing Promptify couple.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Do not change auth or the home rules already specified.

The phone already shows sample pins, a 2026 recap, throwbacks, frames, a book preview, and a widget board. This document is the server behavior. Do not call a map SDK, a language model, a print shop, or an OS widget API.

## Fit the existing service

Add this behavior to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

Recap numbers, throwbacks, and page counts are derived from memories the couple already saved. The server does not invent them with a model.

## 1. Memory pins

A pin is a place label attached to a snap or meetup. Store the text the couple entered. Do not geocode it and do not return map tiles.

`POST /api/v1/couples/current/pins`

```json
{
  "placeName": "Cubbon Park",
  "cityLabel": "Bengaluru",
  "coordsLabel": "12.98° N, 77.59° E",
  "caption": "First meetup doodle under the rain trees",
  "kind": "meetup",
  "memoryId": "uuid"
}
```

`placeName` and `cityLabel` are 1 to 80 characters. `coordsLabel` is 1 to 40 characters and is displayed as written. `caption` is 1 to 160 characters. `kind` is `snap` or `meetup`. `memoryId` is optional and must belong to this home. `201` returns the pin with `id` and `occurredAt` copied from the memory, or the request time when no memory is attached.

`GET /api/v1/couples/current/pins?kind=snap|meetup&city=Bengaluru` returns the couple’s pins, newest first. Omit `kind` or `city` to skip that filter. City match is case-insensitive on `cityLabel`.

`DELETE /api/v1/couples/current/pins/{id}` removes one pin. A pin from another home is `404`.

## 2. Relationship recap

`GET /api/v1/couples/current/recap?period=year|month`

`year` uses the current calendar year in `Asia/Kolkata`. `month` uses the current month. The response is computed, not stored.

```json
{
  "periodLabel": "2026 Wrapped",
  "topMood": "Miss u",
  "topMoodCount": 42,
  "topDoodleColor": "Coral",
  "topDoodleHex": "#FF6B6B",
  "longestStreakDays": 18,
  "totalDoodles": 86,
  "highlightMemoryTitle": "Cubbon Park doodle"
}
```

`periodLabel` is `{year} Wrapped` or `{Month} Recap`.

`topMood` is the mood label that appears most often on mood memories in the period. Ties go to the label that appeared first. `topMoodCount` is that count. When there are no moods, use `topMood: "None"` and `topMoodCount: 0`.

`totalDoodles` counts doodle memories in the period. `topDoodleColor` and `topDoodleHex` come from the most common stroke color in those doodles. Map `#FF6B6B` to `Coral`, `#FFD166` to `Butter`, and `#A78BFA` to `Lavender`. Any other hex keeps its hex as the name. When there are no strokes, use `Coral` and `#FF6B6B` with `totalDoodles: 0`.

`longestStreakDays` is the longest run of consecutive days, in `Asia/Kolkata`, on which the home saved at least one memory. `highlightMemoryTitle` is the memory title with the most reactions in the period. Ties use the newest memory. When the period is empty, use `No memory yet` and `longestStreakDays: 0`.

## 3. On this day

`GET /api/v1/couples/current/throwbacks`

Returns up to three memories, one per bucket, whose `createdAt` falls on this calendar day in `Asia/Kolkata` at each offset:

| Bucket | Offset |
| --- | --- |
| `1 Month Ago` | 1 calendar month |
| `6 Months Ago` | 6 calendar months |
| `1 Year Ago` | 1 calendar year |

```json
{
  "throwbacks": [
    {
      "id": "uuid",
      "bucket": "1 Month Ago",
      "dateLabel": "8 Nov 2026",
      "title": "Tea-cup doodle",
      "kind": "doodle"
    }
  ],
  "pinnedThrowbackId": "uuid"
}
```

`kind` is `doodle` when the memory has strokes, otherwise `snap`. Omit a bucket that has no memory. `dateLabel` is `D MMM YYYY` in English.

`PUT /api/v1/couples/current/throwbacks/pin`

```json
{ "memoryId": "uuid" }
```

Pins that memory on the caller’s widget preview. The memory must be one of the three current throwbacks, otherwise `400`. Each member has their own pin. `DELETE` on the same path clears it. `pinnedThrowbackId` is `null` when nothing is pinned or the pinned memory is no longer in today’s throwbacks.

## 4. Widget theme

One theme per member. It does not change the partner’s theme.

`GET /api/v1/couples/current/widget-theme`

`PUT /api/v1/couples/current/widget-theme`

```json
{
  "activeFrame": "monsoon",
  "fontStyle": "handwritten"
}
```

`activeFrame` is `classic`, `monsoon`, `winter`, `valentines`, `diwali`, or `polaroid`. `fontStyle` is `sans`, `handwritten`, or `editorial`. The default before the first save is `classic` and `sans`.

## 5. Keepsake reservation

This records a reservation. It does not charge a card, create a shipment, or call a printer.

One draft per member.

`GET /api/v1/couples/current/keepsake`

`PUT /api/v1/couples/current/keepsake`

```json
{
  "editionTitle": "Aarav & Diya, 2026",
  "format": "Hardcover 8x8",
  "selectedCount": 24,
  "recipientName": "Diya",
  "citySummary": "Bengaluru 560001"
}
```

`editionTitle` and `recipientName` are 1 to 80 characters. `citySummary` is 1 to 120 characters. `format` is `Hardcover 8x8` or `Softcover Mini`. `selectedCount` is `12`, `24`, or `48`. The server sets `totalPages` to `selectedCount * 2` for hardcover and `selectedCount` for mini. A PUT after reserve is `409` until the draft is reopened.

`POST /api/v1/couples/current/keepsake/reserve` sets `orderSubmitted` to `true` and returns the draft. A second reserve is `409`.

`POST /api/v1/couples/current/keepsake/reopen` sets `orderSubmitted` back to `false` so the draft can change. It does not contact a printer.

## 6. Widget stack

One stack per member. Three slots can be set independently.

`GET /api/v1/couples/current/widget-stack`

`PUT /api/v1/couples/current/widget-stack`

```json
{
  "lockScreenWidget": "Countdown",
  "homePrimaryWidget": "Doodle",
  "homeSecondaryWidget": "Pet & Streak"
}
```

`lockScreenWidget` is `Countdown`, `Mood`, or `Doodle`. `homePrimaryWidget` is `Doodle`, `Photo Frame`, or `Countdown`. `homeSecondaryWidget` is `Pet & Streak`, `Now Playing`, or `Flight Tracker`. Defaults are `Countdown`, `Doodle`, and `Pet & Streak`.

The response includes a `preview` object the phone can render without another lookup:

- `Countdown` uses the home meetup title, or `No meetup` when none is set.
- `Mood` uses the caller’s latest mood label, or `No mood`.
- `Doodle` is the title of the newest doodle memory, or `Shared doodle`.
- `Photo Frame` is the title of the newest snap, or `Latest snap`.
- `Pet & Streak` is `{petName} · {streakDays}d` from the companion already stored for the home.
- `Now Playing` is the current shared track title, or `Nothing playing`.
- `Flight Tracker` is `{origin} → {destination}` from the stored flight, or `No flight`.

Saving the stack does not register a widget with iOS or Android.

## Acceptance tests

- A pin saved by one member is returned to the other, and `?kind=meetup` hides snaps.
- A year recap counts only memories inside the current year, and an empty year returns the empty defaults.
- Throwbacks return at most one memory per bucket, and pinning a memory outside those three is `400`.
- One member’s monsoon frame does not change the other member’s classic frame.
- Hardcover with 24 memories reports 48 pages. Mini with 24 reports 24. Reserve blocks a later PUT until reopen.
- The stack preview for `Flight Tracker` matches the flight row, and a user outside the home gets `404`.

## Do not do

- Do not call a map, geocoding, language-model, print, payment, or OS widget API.
- Do not store device coordinates beyond the label the couple typed.
- Do not let one member overwrite the other’s theme, pin, keepsake draft, or widget stack.
