# PRD: Time-zone dinner table

Each member can mark that they are eating and attach the meal label they typed. The phone draws the candle. The server stores the flags and the labels.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no linked home gets `404`. Do not change auth. Do not read the clock beyond storing the text the user sent, and do not infer a meal from the hour.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

## Behavior

Each member has `eatingNow` and `mealLabel` (1 to 60 characters). Defaults are `eatingNow: false` and `mealLabel: "No meal yet"`.

A PUT updates only the caller. The GET returns both sides. `userEatingNow` is the caller. `partnerEatingNow` is the other member. The same mapping applies to the meal labels.

Turning `eatingNow` off keeps the last meal label. It does not clear it.

There is no presence timeout in this version. The flag stays until that member sends `false`.

## API

`GET /api/v1/couples/current/dinner-table`

```json
{
  "userEatingNow": true,
  "partnerEatingNow": false,
  "userMealLabel": "Idli, 8:30 AM IST",
  "partnerMealLabel": "Toast, 3:00 AM GMT"
}
```

`PUT /api/v1/couples/current/dinner-table`

```json
{ "eatingNow": true, "mealLabel": "Idli, 8:30 AM IST" }
```

An empty meal label is `400`.

## Acceptance tests

- User A’s PUT `eatingNow: true` makes User B’s `partnerEatingNow` true and leaves B’s own flag unchanged.
- Turning eating off keeps the previous meal label.
- A 61-character label is `400`.
- A user outside the home gets `404`.

## Do not do

- Do not convert time zones on the server. The label is display text.
- Do not light a candle from a location or a calendar event.
