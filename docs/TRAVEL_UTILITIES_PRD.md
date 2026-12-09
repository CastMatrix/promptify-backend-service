# PRD: Travel utilities

Implement flight tracking, a synchronized watch-party countdown, gift hints, and free-time overlap for an existing Promptify couple.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Do not change auth or the home rules already specified.

The phone already shows these with sample flights, gifts, and hours. This document is the server behavior. Do not call a flight vendor, Netflix, or a calendar provider.

## Fit the existing service

Add this behavior to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

## 1. Flight tracker

One tracked flight per home. Either member may replace it. The server stores what the couple entered. It does not look up a live airline feed.

`PUT /api/v1/couples/current/flight`

```json
{
  "flightNumber": "6E-5312",
  "originCode": "BLR",
  "destinationCode": "DEL",
  "status": "in_air",
  "progressPercent": 68,
  "landingCountdownLabel": "Lands in 1h 18m",
  "departureTimeLocal": "6:40 PM",
  "arrivalTimeLocal": "9:25 PM"
}
```

`flightNumber` matches `^[A-Z0-9]{1,3}-[A-Z0-9]{1,5}$` after trimming and uppercasing. Airport codes are exactly 3 letters. `status` is `scheduled`, `in_air`, or `landed`. `progressPercent` is an integer `0` through `100`. `scheduled` must be `0`. `landed` must be `100`. The two time labels and the countdown label are each 1 to 40 characters.

`GET /api/v1/couples/current/flight` returns that object plus `updatedAt`, or `null` before the first save.

Both phones read the same row. A preset such as “In Air 68%” is just another PUT from the phone.

## 2. Watch-party timer

The countdown is a shared timestamp, not a chat message. Both phones derive `3`, `2`, `1`, `PLAY` from `startsAt`.

`GET /api/v1/couples/current/watch-party`

```json
{
  "selectedPlatform": "Netflix",
  "titleHint": "Crime thriller episode",
  "youReady": false,
  "partnerReady": true,
  "status": "idle",
  "startsAt": null
}
```

`selectedPlatform` is `Netflix`, `JioHotstar`, `YouTube`, or `Prime`. `titleHint` is 0 to 80 characters. `status` is `idle`, `counting`, or `playing`.

`PUT /api/v1/couples/current/watch-party`

```json
{
  "selectedPlatform": "Netflix",
  "titleHint": "Crime thriller episode",
  "ready": true
}
```

Updates the shared platform and title, and the caller’s ready flag. It does not start the countdown.

`POST /api/v1/couples/current/watch-party/start` is allowed only when both members are ready. Otherwise `409`. It sets `status` to `counting` and `startsAt` to 3 seconds in the future. A start while `counting` is `409`.

Clients treat:

- `now < startsAt - 2s` as `3`
- `now < startsAt - 1s` as `2`
- `now < startsAt` as `1`
- `now >= startsAt` and `now < startsAt + 4s` as `PLAY`
- after that, `status` reads as `playing`

`POST /api/v1/couples/current/watch-party/reset` sets `status` to `idle`, clears `startsAt`, and leaves platform, title, and ready flags unchanged. Reset during the 3-second count is allowed.

## 3. Wishlists and spoiler shield

Two lists live on one couple: hints I added for my partner, and hints my partner added for me.

`GET /api/v1/couples/current/wishlist?view=gifts|hints`

`gifts` returns items the caller added. `hints` returns items the partner added. Default is `gifts`.

```json
{
  "id": "uuid",
  "title": "Linen shirt",
  "urlOrNote": "The shop on Church Street",
  "sizeOrVariant": "Size M",
  "occasion": "Birthday",
  "addedByUserId": "uuid",
  "isClaimed": false,
  "spoilerShield": true
}
```

`POST /api/v1/couples/current/wishlist`

```json
{
  "title": "Linen shirt",
  "urlOrNote": "The shop on Church Street",
  "sizeOrVariant": "Size M",
  "occasion": "Birthday",
  "spoilerShield": true
}
```

`title` is 1 to 80 characters. `urlOrNote` is 1 to 300 characters. `sizeOrVariant` is optional, 1 to 40 characters. `occasion` is `Birthday`, `Anniversary`, or `Just Because`. The author is the caller. New items are unclaimed. `201`.

When the recipient fetches `hints` and `spoilerShield` is `true`, the response keeps `id`, `occasion`, `spoilerShield`, and `isClaimed`, and sets `title`, `urlOrNote`, and `sizeOrVariant` to `null`. The author always receives the full item on `gifts`.

`POST /api/v1/couples/current/wishlist/{id}/claim` toggles `isClaimed`. Either member may claim. The response never includes a claimer name. The badge stays “Claimed (Secret)”.

`PATCH /api/v1/couples/current/wishlist/shield`

```json
{ "enabled": true }
```

Sets `spoilerShield` on every item the partner added for the caller. It does not change items the caller added.

## 4. Free-time overlap

No external calendar. Each member submits the hours they are free, in their own civil time, for one date.

`PUT /api/v1/couples/current/availability`

```json
{
  "timezone": "Asia/Kolkata",
  "date": "2026-12-08",
  "freeHours": [19, 20, 21, 22]
}
```

`timezone` is an IANA name. `date` is `YYYY-MM-DD` in that timezone. `freeHours` contains unique integers `0` through `23`. This replaces the caller’s row for that date.

`GET /api/v1/couples/current/availability?date=2026-12-08`

The date is interpreted in the caller’s saved timezone. The response converts the partner’s free hours onto the caller’s clock.

```json
{
  "yourTzLabel": "IST (UTC+5:30)",
  "partnerTzLabel": "GMT (UTC+0)",
  "offsetHoursDiff": 5.5,
  "slots": [
    { "hourLabel": "8 PM", "yourFree": true, "partnerFree": true, "isOverlap": true }
  ],
  "bestOverlapLabel": "Best call overlap: 8 PM – 10 PM your time"
}
```

Return one slot per caller hour from `0` through `23`. `isOverlap` is `yourFree && partnerFree`. `bestOverlapLabel` is the longest continuous run of overlap hours, formatted in the caller’s clock, or `null` when there is no overlap. `offsetHoursDiff` is the partner offset minus the caller offset, in hours, and may be a half hour.

Before a member saves a timezone, use `Asia/Kolkata` for the caller and `Etc/UTC` for a missing partner, and treat missing free hours as none.

## Acceptance tests

- `6e-5312` is stored as `6E-5312`. `scheduled` with progress `68` is `400`.
- Both users read the same flight after one PUT.
- Watch-party start before both are ready is `409`.
- After start, `startsAt` is about 3 seconds ahead, and reset clears it.
- A shielded hint hides title and note from the recipient and still shows them to the author.
- Claim does not return a claimer id.
- Two free-hour ranges in different timezones produce `isOverlap: true` only on the caller’s hours where both are free.
- A user outside the home gets `404`.

## Do not do

- Do not call a flight, streaming, retailer, or calendar API.
- Do not reveal a shielded title through another field or list.
- Do not store who claimed a gift.
