# Design: Decision roulette spin history

## Goal

Keep a durable, append-only record of every **settled spin** so the couple can look back at what the wheel chose, who contributed the idea, and when—without changing how asks, accepts, or the live wheel work today.

## What we already have

- `decision_ideas`: all ideas; `revealed_at` set when that idea **wins** a spin (per-idea reveal).
- `decision_state`: one row per home with `last_winner_idea_id`, `spin_round` (monotonic counter).

`last_winner_idea_id` only remembers the **latest** winner. Older outcomes are lost when a new spin settles.

## Proposed data model

New table `decision_spin_events` (append-only):

| Column | Type | Notes |
|--------|------|--------|
| `id` | UUID | PK |
| `home_id` | UUID | FK → homes |
| `spin_round` | INT | Copy of `decision_state.spin_round` at settle time (1-based, unique per home) |
| `winner_idea_id` | UUID | FK → decision_ideas |
| `winner_user_id` | UUID | Author of the winning idea (denormalized for history if idea deleted later) |
| `winner_title` | VARCHAR(120) | Snapshot at spin time (so history survives idea delete) |
| `spun_by_user_id` | UUID | Who called `POST …/decide/spin` |
| `settled_at` | TIMESTAMPTZ | When spin completed |

Index: `(home_id, settled_at DESC)`, unique `(home_id, spin_round)`.

**Insert** inside `SpinDecision.execute` in the same transaction as `markIdeaRevealed` + `upsertState`.

**Do not** write history on reset; reset only clears `last_winner_idea_id` on state.

## API

`GET /api/v1/couples/current/decide/history?limit=30&cursor=…`

Response:

```json
{
  "items": [
    {
      "id": "uuid",
      "spinRound": 3,
      "settledAt": "2026-12-24T18:00:00.000Z",
      "winnerTitle": "Movie night",
      "winnerByName": "Diya",
      "winnerByMe": false,
      "spunByMe": true
    }
  ],
  "nextCursor": null
}
```

Viewer-relative flags (`winnerByMe`, `spunByMe`) like other couple features. Titles in history are always visible to both (they were revealed at spin time).

Optional: `GET …/decide/history/:spinRound` for a single entry (deep link after animation).

## Mobile UX (later)

- **Decide screen**: link “Past spins” under the wheel → scrollable timeline (round number, date, winner title, who added it).
- Reuse Decide visual language (coral / purple chips, no new game loop).
- Realtime: optional `partner:decide:spin-settled` payload includes `spinRound` so the other phone can toast “Round 3: Movie night”.

## Reveal rules (unchanged, enforced server + client)

| Surface | Partner idea, not yet won |
|---------|----------------------------|
| List row | Hidden title, “Hidden from you” |
| Wheel slice | Placeholder label + partner name (e.g. “Surprise”) |
| After spin on that idea | `revealed_at` set → both see title everywhere |

Your own ideas are always readable on your phone only until they win (then both see them if they were the winning idea—actually own ideas are always visible to you; partner still hidden until win).

## Migration path

1. Migration + repository `insertSpinEvent`, `listSpinEventsByHomeId`.
2. Wire `SpinDecision` transaction.
3. Unit tests: two spins → two rows; reset does not delete history.
4. Mobile: types, API, simple history screen behind feature flag.

## Out of scope

- Undoing a spin or editing history.
- Showing losing slices from past spins on the wheel.
- Storing full wheel JSON or RNG seed (not needed for v1).