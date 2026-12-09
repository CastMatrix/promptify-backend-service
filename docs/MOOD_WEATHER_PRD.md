# PRD: Mood weather wallpaper

A per-member wallpaper preset. The phone paints the gradient. The server stores the mode.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Do not change auth. Do not render particles or images on the server.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

## Behavior

Each member has `weatherMode` and `autoSyncWithMoods`. Modes are `sunny_glow`, `cozy_rain`, `late_neon`, and `date_sparks`. Default is `sunny_glow` and `autoSyncWithMoods: false`.

When `autoSyncWithMoods` is `true`, the server sets `weatherMode` from the caller’s latest mood memory and ignores a different `weatherMode` in that request:

| Mood label | Mode |
| --- | --- |
| `Sleepy` | `late_neon` |
| `Eating` | `cozy_rain` |
| `Miss u` | `date_sparks` |
| anything else, or no mood | `sunny_glow` |

One member’s wallpaper does not change the partner’s row. The GET includes the partner’s mode so the phone can show it, without copying it onto the caller.

## API

`GET /api/v1/couples/current/mood-weather`

```json
{
  "weatherMode": "date_sparks",
  "autoSyncWithMoods": true,
  "partnerWeatherMode": "sunny_glow"
}
```

`PUT /api/v1/couples/current/mood-weather`

```json
{ "weatherMode": "cozy_rain", "autoSyncWithMoods": false }
```

## Acceptance tests

- With auto-sync on and latest mood `Sleepy`, the stored mode is `late_neon` even if the body says `sunny_glow`.
- User A’s PUT does not change User B’s `weatherMode`.
- A user outside the home gets `404`.

## Do not do

- Do not generate a bitmap wallpaper.
- Do not sync weather from a forecast API.
