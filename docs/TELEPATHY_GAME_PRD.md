# PRD: Telepathy 10-second sync

A simultaneous answer round. Both phones hide the partner’s text until the 10 seconds are over.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Do not change auth. Do not open a socket. Clients poll.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

## Behavior

One round per home. `POST start` sets `prompt` (1 to 80 characters), `startsAt` to now, and clears both entries and the match flag. Starting during a running round is `409`.

`secondsLeft` is `max(0, 10 - elapsed)`. `isRunning` is `secondsLeft > 0`.

`PUT entry` accepts `myEntry` of 0 to 40 characters only while `isRunning`. After that it is `409`.

Until `isRunning` is false, `partnerEntry` is `null`. After the round, both entries are visible. `matchedBadgeUnlocked` is `true` when both trimmed, case-insensitive entries are equal and non-empty. The server decides the match. The client does not send it.

## API

`GET /api/v1/couples/current/telepathy`

```json
{
  "prompt": "First fruit you both think of",
  "secondsLeft": 0,
  "isRunning": false,
  "myEntry": "mango",
  "partnerEntry": "Mango",
  "matchedBadgeUnlocked": true
}
```

`POST /api/v1/couples/current/telepathy/start`

```json
{ "prompt": "First fruit you both think of" }
```

`PUT /api/v1/couples/current/telepathy/entry`

```json
{ "myEntry": "mango" }
```

## Acceptance tests

- During the 10 seconds, each user sees their own entry and `partnerEntry: null`.
- `mango` and `Mango` match after the round. An empty entry does not match.
- An entry written after `secondsLeft` hits 0 is `409`.
- A user outside the home gets `404`.

## Do not do

- Do not score with a language model.
- Do not reveal the partner entry through a list, log field, or webhook.
