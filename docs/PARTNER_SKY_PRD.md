# PRD: Partner sky

The Today screen paints the partner’s local weather, not the caller’s. Aarav’s phone shows Diya’s sky. Diya’s phone shows Aarav’s sky. The phone already draws the gradient, rain, snow, and lightning. This document is only the server behavior those numbers should come from.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Do not change auth. This is not the mood wallpaper in `MOOD_WEATHER_PRD.md`. Do not read or write `weatherMode`.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

The Google Weather API key stays in server configuration. The phone never receives it and never calls Google.

## Place

Each member stores one home place. A member can replace only their own place. The partner cannot edit it.

`PUT /api/v1/couples/current/sky-place`

```json
{
  "city": "London",
  "latitude": 51.5074,
  "longitude": -0.1278,
  "timeZone": "Europe/London"
}
```

`city` is 1 to 40 characters after trim. `latitude` is `-90` through `90`. `longitude` is `-180` through `180`. `timeZone` must be an IANA name that `Intl.DateTimeFormat` accepts. Anything else is `400`.

Saving a place does not copy it onto the partner. A pending home with no partner may still save the caller’s place. Unlink keeps the place row so a later home does not inherit it: the place belongs to the membership, and unlink leaves it unread.

## Partner sky

`GET /api/v1/couples/current/partner-sky`

Allowed only when the home is linked. Pending or unlinked is `404`.

The server loads the partner’s place, then the cached Google observation for that place. It never returns the caller’s own sky on this route.

```json
{
  "partnerName": "Diya",
  "city": "London",
  "condition": "LIGHT_RAIN",
  "celsius": 10,
  "humidity": 84,
  "windKph": 18,
  "sunriseLocal": "7:48",
  "sunsetLocal": "3:52",
  "hourly": [
    { "hourLabel": "10 AM", "condition": "LIGHT_RAIN", "celsius": 10 },
    { "hourLabel": "11 AM", "condition": "RAIN", "celsius": 11 }
  ],
  "observedAt": "2026-12-08T05:10:00.000Z",
  "stale": false
}
```

`partnerName` is the partner’s user `name`. `hourly` is the next 6 local hours in `timeZone`, labels like `9 AM` without a leading zero. `sunriseLocal` and `sunsetLocal` are `h:mm` in that same zone, 12-hour, no `AM` suffix. Hour `0` is `12:mm`.

`celsius`, `humidity`, and `windKph` are integers. Humidity is `0` through `100`. Wind is kilometres per hour, converted from whatever unit Google returns. Temperature is rounded half up. Negative temperatures are allowed.

If the partner has not saved a place, `data` is `null`.

## Condition values

`condition` is only one of the values the phone already paints:

`CLEAR`, `MOSTLY_CLEAR`, `PARTLY_CLOUDY`, `MOSTLY_CLOUDY`, `CLOUDY`, `LIGHT_RAIN`, `RAIN`, `HEAVY_RAIN`, `RAIN_SHOWERS`, `HEAVY_RAIN_SHOWERS`, `THUNDERSTORM`, `HEAVY_THUNDERSTORM`, `SNOW`, `HAIL`, `FOG`, `WINDY`.

The phone chooses the emoji and the animation from `condition`. The server does not send an emoji, a gradient, or a Lottie file.

If Google returns a type outside that list, map it before saving:

| Google type contains | Stored condition |
| --- | --- |
| `THUNDER` | `THUNDERSTORM`, or `HEAVY_THUNDERSTORM` when the type also contains `HEAVY` |
| `HAIL` | `HAIL` |
| `SNOW` | `SNOW` |
| `HEAVY` and `SHOWER` | `HEAVY_RAIN_SHOWERS` |
| `SHOWER` | `RAIN_SHOWERS` |
| `HEAVY` and `RAIN` | `HEAVY_RAIN` |
| `LIGHT` and `RAIN` | `LIGHT_RAIN` |
| `RAIN` | `RAIN` |
| `FOG` or `MIST` | `FOG` |
| `WIND` | `WINDY` |
| `CLEAR` | `CLEAR`, or `MOSTLY_CLEAR` when the type contains `MOSTLY` |
| anything else | `CLOUDY` |

Apply the first matching row from the top.

## Cache

After a successful Google read, store the normalized sky on the partner’s place with `observedAt`. A later GET within 30 minutes returns that row and does not call Google. After 30 minutes, refresh. If Google fails and a row exists, return that row with `stale: true`. If Google fails and no row exists, use the existing server-error response. Do not add a new `AppError` code.

Refreshing is per place, not per caller. Aarav and a second device of Aarav share Diya’s cached sky.

## Acceptance tests

- Linked as Aarav, the GET returns Diya’s city and condition, and omits Bengaluru when that place is Aarav’s.
- Linked as Diya, the same rows return Aarav’s sky.
- User A’s `PUT` sky-place does not change User B’s city or coordinates.
- A Google type of `LIGHT_SNOW` is stored as `SNOW`.
- A second GET inside 30 minutes does not call Google again.
- A caller with no linked home gets `404`.
- Mood wallpaper `weatherMode` is unchanged by these routes.

## Do not do

- Do not let the phone POST a condition. The tap-to-cycle control in the mock stays on the device until this GET exists.
- Do not render particles, video, or images.
- Do not call Google from a cron for every user. Refresh only when a member opens this GET and the cache is older than 30 minutes.
- Do not put the API key in OpenAPI examples or logs.
