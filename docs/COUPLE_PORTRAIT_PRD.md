# PRD: Couple portraits

Two circles sit slightly overlapped, one for each person. The caller can replace only their own photo. The partner’s circle is visible and cannot be edited from this phone.

Depends on `COUPLE_SHARED_HOME_PRD.md`. A caller with no pending or linked home gets `404`. Do not change auth. Do not add photo upload for snaps, doodles, capsules, or memories.

## Fit the existing service

Add this to `src/modules/couples`. Use the same layering, Zod validation, `sendSuccess` envelope, `AppError` codes, Sequelize migrations, container wiring, OpenAPI, and two-user integration tests as the shared-home PRD.

The portrait belongs to the user, not the home. Unlink keeps the file. A later home shows the same photo. Do not copy one member’s file onto the other.

There is no user id in the write path. The server always writes the authenticated caller. A body field that names the other member is `400`.

## Read both circles

`GET /api/v1/couples/current/portraits`

Allowed for a pending home (partner fields are `null`) and a linked home.

```json
{
  "you": {
    "name": "Aarav",
    "imageUrl": null,
    "updatedAt": null
  },
  "partner": {
    "name": "Diya",
    "imageUrl": "/api/v1/couples/current/portraits/partner",
    "updatedAt": "2026-12-08T09:00:00.000Z"
  }
}
```

`imageUrl` is `null` when that person has not saved a photo. The partner URL is a path on this API, not a public CDN link. The phone draws the caller’s circle in front on the left and the partner’s circle behind on the right, overlapping by about one fifth of the diameter, with a ring the color of the card so the two circles read as one mark.

## Replace your photo

`PUT /api/v1/couples/current/portrait`

`multipart/form-data` with one file field named `image`.

- Content type is `image/jpeg`, `image/png`, or `image/webp`.
- Size is 1 byte through 2_000_000 bytes.
- Anything else, a missing file, or an extra owner field is `400`.

The server stores the bytes on disk under a configured directory, keyed by the caller’s user id. Do not store the bytes in MySQL. Replace the previous file for that user. Response `200` with the caller’s portrait object: `name`, `imageUrl` of `/api/v1/couples/current/portraits/me`, and `updatedAt`.

`DELETE /api/v1/couples/current/portrait` removes the caller’s file and later reads return `imageUrl: null`. Deleting when none exists is still `200`.

## Open a photo

`GET /api/v1/couples/current/portraits/me`

`GET /api/v1/couples/current/portraits/partner`

Both require the caller to belong to the current home. Return the image bytes and the stored content type. `404` when that side has no photo, when `partner` is requested on a pending home, or when the caller has no home. Do not accept any other path segment.

## Acceptance tests

- User A’s upload changes A’s `imageUrl` and leaves User B’s photo unchanged.
- User B’s GET of `partner` returns User A’s bytes after that upload.
- A request that includes a partner id or `forUserId` is `400` and changes nothing.
- A 2_000_001 byte file is `400`.
- Delete clears only the caller.
- A caller with no home gets `404`.

## Do not do

- Do not accept an image URL from the client.
- Do not let one member upload, replace, or delete the other member’s file.
- Do not add a public unauthenticated image URL.
- Do not use this route for snaps or special moments.
