# PRD: Special moments

A member writes down one shared day: a mark, a name, an optional story, and the date it happened. Both people see it in the vault. This is a memory of kind `moment`. It is not a doodle, snap, mood, question, or milestone.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no pending or linked home gets `404`. Do not change the doodle, snap, mood, question, meetup, or milestone rules already specified.

## Fit the existing service

Add this to `src/modules/couples` on the existing memories table. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

`GET /api/v1/couples/current/memories` already lists the vault. Extend the `kind` query so `moment` is allowed beside `doodle`, `snap`, `qa`, and `mood`. The Moments filter on the phone sends `kind=moment`. Omitting `kind` still returns every kind, including moments.

## Save

`POST /api/v1/couples/current/memories`

```json
{
  "kind": "moment",
  "emoji": "💍",
  "title": "The night the rain started",
  "note": "We shared one umbrella.",
  "occurredAt": "2026-12-01T00:00:00.000Z"
}
```

`emoji` is one of `💍`, `✈️`, `💋`, `😂`, `🌧️`, `🏠`, `🎂`, `🌙`. Any other mark is `400`.

`title` is trimmed, 1 to 60 characters. `note` is optional, trimmed, at most 280 characters. An empty note is stored as `null`. `occurredAt` is an ISO timestamp. It may be in the past. It may be at most 24 hours ahead of the server clock. Anything else is `400`.

Do not accept `strokes` or `snapId` when `kind` is `moment`. Those fields are `400` on this kind.

The author is the caller. `createdAt` is the time of the save. `occurredAt` is the day the couple is remembering. The vault shows `occurredAt`.

Response `201` with the memory:

```json
{
  "id": "uuid",
  "kind": "moment",
  "emoji": "💍",
  "title": "The night the rain started",
  "note": "We shared one umbrella.",
  "occurredAt": "2026-12-01T00:00:00.000Z",
  "createdAt": "2026-12-08T10:00:00.000Z",
  "authorId": "uuid",
  "reaction": null
}
```

Either member may save. Saving does not replace an older moment. There is no update route.

The existing reaction route applies. The partner may set one reaction. The author reacting to their own moment is `409`.

## Acceptance tests

- A saved moment appears for both members on `GET` with `kind=moment` and on `GET` with no kind filter.
- An emoji outside the eight marks is `400`.
- A title of 61 characters is `400`.
- A note of 281 characters is `400`.
- `occurredAt` more than 24 hours in the future is `400`.
- A moment body that includes strokes is `400`.
- The author cannot react to their own moment. The partner can.
- A caller with no home gets `404`.
- Doodle and snap creates still follow the shared-home rules.

## Do not do

- Do not turn a moment into a photo upload.
- Do not let one member edit or delete the other’s moment in this version.
- Do not count a moment as a milestone or as the meetup.
- Do not change auth.
