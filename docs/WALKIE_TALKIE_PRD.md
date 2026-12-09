# PRD: Walkie-talkie presence

A hold-to-speak presence flag for an existing Promptify couple. This version stores timing only. It does not store or stream audio.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Do not change auth. Do not open a microphone, send push, or register an iOS Live Activity or Android ongoing notification.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

## Behavior

Each member has `isTransmitting` and `lastClipDurationSec`. `incomingActive` on a GET is the other member’s `isTransmitting`. `silentModeBanner` is the caller’s own preference and is never shown as the partner’s banner.

A clip is metadata: an integer duration from 1 to 15 seconds. There is no audio URL and no bytes.

If `isTransmitting` stays true for more than 15 seconds, the next read treats it as `false` and sets `lastClipDurationSec` to 15. The phone should also send an explicit stop.

## API

`GET /api/v1/couples/current/walkie`

```json
{
  "isTransmitting": false,
  "incomingActive": false,
  "silentModeBanner": false,
  "lastClipDurationSec": 4
}
```

`PUT /api/v1/couples/current/walkie`

```json
{
  "isTransmitting": false,
  "silentModeBanner": true,
  "lastClipDurationSec": 4
}
```

`lastClipDurationSec` is required when `isTransmitting` is `false` and must be 0 through 15. Sending `true` does not change the stored duration. A duration above 15 is `400`.

## Acceptance tests

- User A transmitting makes User B’s `incomingActive` true and does not change B’s `silentModeBanner`.
- A stop with duration 4 stores 4. A stop with duration 0 stores 0. Duration 16 is `400`.
- A user outside the home gets `404`.

## Do not do

- Do not accept audio uploads, WebRTC, or sockets for this feature.
- Do not deliver a ringer or a system banner. The phone only displays the stored flag.
