# PRD: Proximity radar

A shared distance stage the couple sets by hand. This is not device location.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Do not change auth. Do not read GPS, Bluetooth, Wi-Fi, or nearby devices.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

## Behavior

One stage per home. Either member may replace it. The allowed pairs are fixed:

| `stageLabel` | `distanceMeters` |
| --- | --- |
| `1.2 km` | 1200 |
| `400 m` | 400 |
| `50 m` | 50 |
| `Look behind you!` | 5 |

`activeWithin5km` is `true` for every allowed stage, because each distance is under 5 km. A body that pairs a label with a different meter value is `400`. The default before the first save is `1.2 km` / 1200 / `true`.

## API

`GET /api/v1/couples/current/radar`

```json
{
  "activeWithin5km": true,
  "distanceMeters": 50,
  "stageLabel": "50 m"
}
```

`PUT /api/v1/couples/current/radar`

```json
{ "stageLabel": "Look behind you!", "distanceMeters": 5 }
```

Both members read the same row after one PUT.

## Acceptance tests

- `400 m` with `distanceMeters` 1200 is `400`.
- After one member sets `Look behind you!`, the other GET returns 5 meters and that label.
- A user outside the home gets `404`.

## Do not do

- Do not accept latitude, longitude, or a free-form distance.
- Do not claim the stage came from a sensor.
