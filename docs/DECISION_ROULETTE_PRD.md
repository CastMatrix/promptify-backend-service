# PRD: Decision roulette

A couple writes ideas, then spins a wheel that shows only their names. Each person can always read their own ideas. The partner’s words stay hidden until a spin lands on that idea. After it lands, both can read it. Either member may ask to spin. The other member has to accept. Only then may either member spin. Reset works the same way: one member asks, the other accepts, and only then may either member reset. The phone shows exactly two action buttons, and the labels change with this state.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. A pending home cannot use these routes. Do not change auth, the date jar, or the home rules already specified. The date-jar wheel still picks on the phone. This wheel does not.

The phone sample ideas (cook at home, night walk, board game, long call) are placeholders. Do not seed them.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

One roulette per linked home, created on the first read. Ideas belong to the home. Unlink does not need to keep them.

The server stores every title. A response includes `title` only when this caller is allowed to read it. Do not return a hidden title as `null`, and do not accept a query flag that reveals it.

## Ideas

`GET /api/v1/couples/current/roulette/ideas`

Newest first. Every item includes `id`, `addedByUserId`, `addedByName`, and `revealed`. `addedByName` is that member’s display name, so the wheel can draw “Aarav” or “Diya” without the words.

The caller’s own item always includes `title`, before and after it is revealed. The partner’s item includes `title` only when `revealed` is `true`. While it is hidden, omit `title`.

Caller’s own idea:

```json
{
  "id": "uuid",
  "addedByUserId": "uuid",
  "addedByName": "Aarav",
  "title": "Cook at home",
  "revealed": false
}
```

The partner receives the same idea without `title` until a spin reveals it. After that, both members receive `title` and `revealed: true`.

`POST /api/v1/couples/current/roulette/ideas`

```json
{ "title": "Cook at home" }
```

`title` is trimmed, 1 to 80 characters. Empty or longer is `400`. The author is the caller. There is no field for the other member’s id. A body that names someone else is `400`.

Response `201` with the caller’s item, including `title` and `revealed: false`.

Either member may add. Adding does not replace an older idea. There is no update route and no delete route.

## Ask, accept, spin

One spin request per home.

`GET /api/v1/couples/current/roulette/spin`

```json
{
  "status": "idle",
  "intent": null,
  "askedByUserId": null,
  "askedByName": null,
  "canSpin": false,
  "canReset": false
}
```

`status` is `idle`, `waiting`, or `accepted`. `intent` is `null`, `spin`, or `reset`. One request at a time. `canSpin` is `true` only when `intent` is `spin`, `status` is `accepted`, and the home has at least two ideas. `canReset` is `true` only when `intent` is `reset` and `status` is `accepted`. Both members see the same flags.

`POST /api/v1/couples/current/roulette/spin/ask`

```json
{ "intent": "spin" }
```

`intent` is `spin` or `reset`. The caller becomes the asker. `status` becomes `waiting`. `canSpin` and `canReset` stay `false`.

- `intent` omitted or any other value is `400`.
- A spin ask with fewer than two ideas is `409`.
- A spin ask while a request is already `waiting` or `accepted` is `409`.
- A reset ask while a reset request is already `waiting` or `accepted` is `409`.
- A reset ask may replace a spin request that is `waiting` or `accepted`. It may also start from `idle`.

Response `201` with the request object. `askedByName` is the caller’s display name.

`POST /api/v1/couples/current/roulette/spin/accept`

No body. Only the member who did not ask may accept. `status` becomes `accepted`. If `intent` is `spin` and the home still has at least two ideas, `canSpin` becomes `true`. If `intent` is `reset`, `canReset` becomes `true`.

- The asker accepting their own request is `409`.
- Accepting when `status` is `idle` or already `accepted` is `409`.

`POST /api/v1/couples/current/roulette/spin/reset`

No body. Allowed only when `intent` is `reset` and `status` is `accepted`. Otherwise `409`. Either member may call it after that accept, including the asker.

The request returns to `idle`, `intent` is `null`, and both flags are `false`. Ideas that already landed stay `revealed`. Reset does not hide a title and does not pick a new idea.

`POST /api/v1/couples/current/roulette/spin`

No body. The client must not send an idea id. A body that includes one is `400`.

Allowed only when `intent` is `spin`, `status` is `accepted`, and the home has at least two ideas. Otherwise `409`. Either member may call it after that accept, including the asker. A reset accept does not allow this route.

The server picks one idea of this home uniformly at random. It sets that idea `revealed: true`, sets the request back to `idle`, and clears `askedByUserId`. The next spin needs a new ask and a new accept. Other ideas stay as they were.

Response `200`:

```json
{
  "status": "idle",
  "canSpin": false,
  "idea": {
    "id": "uuid",
    "addedByUserId": "uuid",
    "addedByName": "Diya",
    "title": "Night walk",
    "revealed": true
  }
}
```

Both members receive `title` in this response and on the next ideas GET for that id. Ideas that have not landed still follow the own-versus-partner rule.

The phone draws one slice per idea and labels it with `addedByName` only. It does not paint `title` on the wheel. Coral is the caller’s slices. Lavender is the partner’s. That coloring is a client concern.

## Acceptance tests

- The author’s ideas GET includes `title` while `revealed` is `false`. The partner’s GET for that same id omits `title`.
- Ask to spin with one idea is `409`. A second spin ask while one is waiting is `409`.
- The asker accepting is `409`. The other member accepting a spin ask sets `canSpin` to `true` and leaves `canReset` false.
- Spin while `waiting` is `409` and reveals nothing.
- Spin while `accepted` returns one of the home’s ideas with `title`, and the partner’s next ideas GET includes `title` for that id only.
- A second idea by the same author stays hidden from the partner when it was not the one picked.
- After a spin, `status` is `idle` and a new spin without a new ask is `409`.
- Reset while a spin is only `waiting` or `accepted` is `409` and does not reveal an idea.
- A reset ask may replace that spin request. The other member accepting it sets `canReset` to `true`. Reset before that accept is `409`.
- After an accepted reset, the request is `idle` and a revealed idea still includes `title`.
- A spin body that names an idea id is `400`.
- A caller with no linked home gets `404`.

## Do not do

- Do not send a hidden partner title to the client, including inside the spin request or an error body.
- Do not let the client choose which idea wins.
- Do not reveal every partner idea after one spin. Only the idea that landed becomes readable by both.
- Do not reuse the date-jar tonight flag or its categories for this wheel.
- Do not change auth.
