# PRD: Custom sticker tray

A tray of labels the phone can stamp on a doodle. Cutout is a flag the user sets. The server does not see a photo and does not run face detection.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Do not change auth.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

## Behavior

Stickers belong to one member. The partner does not receive them. A member may store at most 24.

Each sticker has `id`, `label` (1 to 40 characters), `emojiOrTag` (1 to 8 characters), and `cutoutReady`. New stickers from a normal create default `cutoutReady` to `false`. `POST cutout` creates one sticker with `cutoutReady: true` and the same field limits. That is the whole cutout simulation.

`DELETE` removes one sticker owned by the caller. Another member’s id is `404`. The 25th create is `409`.

## API

`GET /api/v1/couples/current/stickers`

```json
{
  "stickers": [
    {
      "id": "uuid",
      "label": "Goofy selfie",
      "emojiOrTag": "😜",
      "cutoutReady": true
    }
  ]
}
```

`POST /api/v1/couples/current/stickers`

```json
{ "label": "Heart eyes", "emojiOrTag": "😍" }
```

`POST /api/v1/couples/current/stickers/cutout`

```json
{ "label": "Goofy selfie", "emojiOrTag": "😜" }
```

`DELETE /api/v1/couples/current/stickers/{id}` returns `204`.

## Acceptance tests

- User B’s GET does not list User A’s stickers.
- Cutout returns `cutoutReady: true`. A normal create returns `false`.
- The 25th sticker is `409`.
- A user outside the home gets `404`.

## Do not do

- Do not accept an image, a mask, or a face box.
- Do not run a background-removal model.
