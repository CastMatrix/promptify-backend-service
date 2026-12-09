# PRD: Caught red-handed badges

Mutual opt-in activity badges for an existing Promptify couple.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Do not change auth. Do not read screen time, app usage, or notifications. The phone sends a category the couple picked. The server does not detect Reels, VS Code, or late nights.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

## Behavior

Each member has `optIn` (default `false`) and `category` (`scrolling`, `coding`, or `late_night`). The server owns the badge text:

| Category | Label |
| --- | --- |
| `scrolling` | `Scrolling Reels for 45 mins 👀` |
| `coding` | `Grinding on VS Code 💻` |
| `late_night` | `Up past 2 AM again 🚨` |

A partner sees `activeBadge` only when both members have `optIn: true`. Otherwise `activeBadge` is `null` and `category` of the other person is omitted.

## API

`GET /api/v1/couples/current/red-handed`

```json
{
  "optIn": true,
  "category": "scrolling",
  "partnerOptIn": true,
  "activeBadge": "Scrolling Reels for 45 mins 👀"
}
```

`PUT /api/v1/couples/current/red-handed`

```json
{ "optIn": true, "category": "coding" }
```

Both fields are required. Unknown categories are `400`. This updates only the caller.

## Acceptance tests

- One opted-in member sees `activeBadge: null` until the partner also opts in.
- After both opt in, both users receive the same label for the caller’s category and the partner’s category is not exposed as a second badge field.
- A user outside the home gets `404`.

## Do not do

- Do not call a usage-stats, accessibility, or device-activity API.
- Do not let the client submit a custom badge string.
