# PRD: Half-heart widget pair

Two halves of a shared motif that merge when the couple says the phones touched. No radio, NFC, or proximity hardware.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Do not change auth.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

## Behavior

One pair per home. `motif` is `locket`, `cassette`, or `map`. Default is `locket`.

`phonesSnappedTogether` becomes `true` only when both members have called snap since the last split. A single snap leaves it `false` and records that member as ready. The GET includes `youReady` and `partnerReady`.

Either member may change `motif`. Changing motif clears both ready flags and sets `phonesSnappedTogether` to `false`.

`POST split` clears both ready flags and the merged flag.

## API

`GET /api/v1/couples/current/half-heart`

```json
{
  "motif": "locket",
  "phonesSnappedTogether": false,
  "youReady": true,
  "partnerReady": false
}
```

`PUT /api/v1/couples/current/half-heart`

```json
{ "motif": "cassette" }
```

`POST /api/v1/couples/current/half-heart/snap`

`POST /api/v1/couples/current/half-heart/split`

## Acceptance tests

- The merged flag stays false after only one member snaps, then becomes true after the second snap.
- Changing motif splits the pair.
- Split clears a merged pair for both users.
- A user outside the home gets `404`.

## Do not do

- Do not read NFC, Bluetooth, or GPS to decide the snap.
- Do not store an image of the merged artwork. The phone draws it.
