# PRD: Scratch-off widget

One member hides a short note under foil. The partner’s scratch progress stays on the server. The caption stays hidden until the foil is gone.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Do not change auth. Do not store a photo. The secret is text.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

## Behavior

One scratch card per home, authored by one member. `secretCaption` is 1 to 80 characters. `foilTheme` is `gold`, `silver`, or `rose`.

The recipient has `scratchPercent`, an integer that only increases, from 0 to 100. `isScratched` is `true` only at 100. A PUT with a lower percent than the stored value is `409`.

The author always receives `secretCaption`. The recipient receives `secretCaption: null` until `isScratched` is `true`.

`POST reset` is author-only. It sets percent to 0 and `isScratched` to `false`. The recipient calling reset is `403`.

## API

`GET /api/v1/couples/current/scratch-off`

```json
{
  "isScratched": false,
  "scratchPercent": 40,
  "secretCaption": null,
  "foilTheme": "gold",
  "authorIsYou": false
}
```

`PUT /api/v1/couples/current/scratch-off`

Author body:

```json
{ "secretCaption": "Meet me at Cubbon at 7", "foilTheme": "rose" }
```

Changing the caption resets percent to 0.

Recipient body:

```json
{ "scratchPercent": 60 }
```

An author sending `scratchPercent`, or a recipient sending `secretCaption`, is `403`.

## Acceptance tests

- The recipient GET hides the caption at 80 and shows it at 100.
- Scratch percent 40 after 60 is `409`.
- The recipient cannot reset. The author can, and the caption hides again.
- A user outside the home gets `404`.

## Do not do

- Do not store an image under the foil.
- Do not return the caption in an error body.
