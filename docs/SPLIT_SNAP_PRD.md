# PRD: Dual-camera split-snap

A 2-minute couple snap window. This version stores labels for a front frame and a rear frame. It does not store photos.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Do not change auth. Do not use the camera, photo library, or an image host.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

## Behavior

One open window per home. `POST start` sets `expiresAt` to 120 seconds ahead and clears both members’ capture labels. Starting again while a window is open is `409`.

`secondsLeft` is computed from `expiresAt` and is never stored as the source of truth. When the window has expired, `windowActive` is `false` and captures are `409`.

Each member stores `frontLabel` and `backLabel`, 1 to 40 characters. `partnerSnapped` is `true` only when the other member has saved both labels during this window.

## API

`GET /api/v1/couples/current/split-snap`

```json
{
  "windowActive": true,
  "secondsLeft": 96,
  "frontLabel": "Front selfie",
  "backLabel": "Rear room",
  "partnerSnapped": false
}
```

`POST /api/v1/couples/current/split-snap/start` returns the same shape with `secondsLeft` near 120. `201` the first time.

`PUT /api/v1/couples/current/split-snap/capture`

```json
{ "side": "front", "label": "Front selfie" }
```

`side` is `front` or `back`. The response includes the caller’s labels and the updated `partnerSnapped` from the other member’s progress.

## Acceptance tests

- After start, both users see the same `secondsLeft` within a second.
- A capture after expiry is `409`.
- `partnerSnapped` stays false until the other member has sent both sides.
- A user outside the home gets `404`.

## Do not do

- Do not accept image files, base64, or camera device names.
- Do not extend the window past 120 seconds.
