# PRD: Emergency comfort care package

A pre-written note plus three voice slots and three photo slots. Triggering a rough day lets the partner read that package. This version stores titles only, not audio or image files.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Do not change auth. Do not send push.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

## Behavior

Each member owns one package:

- `sweetNote`, 1 to 160 characters
- `voiceSlots`, exactly 3 titles, each 1 to 40 characters
- `photoSlots`, exactly 3 titles, each 1 to 40 characters
- `roughDayActive`
- `activeSlideIndex`, integer 0 through 5

`voiceCount` and `photoCount` in responses are always 3. Slides 0–2 are the voice titles and 3–5 are the photo titles, in order.

`PUT` edits the caller’s note, slot titles, and slide index. It does not set `roughDayActive`. `POST trigger` sets the caller’s `roughDayActive` to `true`. `POST clear` sets it to `false`. The partner can GET the caller’s package only while `roughDayActive` is `true`; otherwise the partner receives `404` for that package and the caller still receives their own.

## API

`GET /api/v1/couples/current/care-package`

Returns the caller’s package, plus `partnerPackage` or `null`.

```json
{
  "roughDayActive": true,
  "sweetNote": "I am here. Tea is on me.",
  "voiceCount": 3,
  "photoCount": 3,
  "activeSlideIndex": 1,
  "voiceSlots": ["You are safe", "Breathe with me", "I am here"],
  "photoSlots": ["Sunday window", "Tea cup", "Our bench"]
}
```

`PUT /api/v1/couples/current/care-package` updates note, slots, and `activeSlideIndex`.

`POST /api/v1/couples/current/care-package/trigger`

`POST /api/v1/couples/current/care-package/clear`

## Acceptance tests

- A partner GET does not include the caller’s note while `roughDayActive` is false.
- After trigger, the partner sees the note and six titles. After clear, that partner view is gone.
- A slot list that is not length 3 is `400`.
- A user outside the home gets `404`.

## Do not do

- Do not accept audio, image, or base64 bodies.
- Do not send a notification from this endpoint.
