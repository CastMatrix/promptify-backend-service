# PRD: Tamagotchi suitcase lock-out

The shared companion sits on the partner widget with a packed suitcase when a member goes quiet. Sending a doodle brings the pet back.

Depends on `COUPLE_SHARED_HOME_PRD.md` and the companion rules in `SHARED_RITUALS_PRD.md`. A caller with no linked home gets `404`. Do not change auth. The client cannot set `suitcasePacked` directly.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

## Behavior

`partnerIgnoredCount` is how many full calendar days in `Asia/Kolkata` have passed since the caller last saved a doodle memory, capped at 30. The server computes it. It is not a client field.

`suitcasePacked` is `true` when `partnerIgnoredCount` is 2 or more. `reason` is `{partnerName} packed a tiny suitcase because you left them on read!` when packed, and `{partnerName} unpacked and came back.` after a bring-back. The partner sees the same packed flag, because the suitcase is on their widget too.

`POST .../bring-back` requires a doodle memory id that belongs to this home and was created by the caller in the last 10 minutes. It sets the caller’s ignored count to 0 and `suitcasePacked` to `false`. A missing or old memory is `409`.

## API

`GET /api/v1/couples/current/pet-suitcase`

```json
{
  "suitcasePacked": true,
  "reason": "Diya packed a tiny suitcase because you left them on read!",
  "partnerIgnoredCount": 2
}
```

`POST /api/v1/couples/current/pet-suitcase/bring-back`

```json
{ "memoryId": "uuid" }
```

Returns the updated object. `200`.

## Acceptance tests

- A caller with a doodle today gets `suitcasePacked: false` and count 0.
- A caller whose newest doodle is 2 days old gets `suitcasePacked: true`.
- Bring-back with that caller’s fresh doodle clears the flag. A partner’s memory id is `409`.
- A user outside the home gets `404`.

## Do not do

- Do not add a second pet. Reuse the companion from the rituals PRD.
- Do not accept a client-supplied reason or ignored count.
