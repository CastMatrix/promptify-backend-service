# Promptify backend service

A reusable Node.js backend starter for real applications. It is a modular monolith: one deployable process, with business modules split into domain, application, infrastructure, and presentation layers. Authentication, RBAC, user management, PostgreSQL, Redis, BullMQ, and the HTTP foundation are implemented and covered by tests.

This repository is a foundation, not a finished product. Production readiness still depends on the operational requirements in [Limitations](#limitations-and-external-configuration).

## Architecture

Dependencies point inward:

```text
Presentation → Application → Domain
```

Infrastructure implements interfaces declared by the inner layers. `src/app/container.ts` is the composition root: it constructs repositories, use cases, controllers, and workers, and it is the only place that knows how those pieces fit together.

Domain code does not import Express, Sequelize, Redis, JWT libraries, or HTTP types. Application use cases depend on repository interfaces and ports such as `PasswordHasher` and `UnitOfWork`. Sequelize models stay inside infrastructure mappers and repositories. Controllers extract HTTP input, call one use case, and map the result to the response envelope. They do not run queries, open transactions, or hash passwords.

Registration is the reference flow:

```text
POST /api/v1/auth/register
  → Zod validation middleware
  → registration rate limiter
  → AuthController.register
  → RegisterUser use case
      → password policy (domain)
      → PasswordHasher.hash (Argon2id, outside the transaction)
      → UnitOfWork
          → User.register
          → UserRepository.save
          → RoleRepository.assign (default "user" role only)
      → SessionIssuer (its own transaction: session + hashed refresh token)
      → UserRegisteredEvent (after commit; enqueues the welcome job)
  → HTTP-only refresh cookie + JSON response
```

`RegisterUser` is wired in `createContainer`. The use case receives interfaces. The container passes `Argon2PasswordHasher`, `SequelizeUserRepository`, `SequelizeRoleRepository`, and `SequelizeUnitOfWork`. A failed identity transaction rolls back the user and role assignment. Session creation is a second transaction so a session is never stored for a user insert that rolled back. If session creation fails after the user commit, the account exists and can log in.

Auth application code may depend on the users and roles domain. The users module does not import the auth module. When a user is deleted, users call a `SessionTerminator` port. Auth infrastructure implements that port.

## Folder structure

```text
src/
  main.ts                     process entry, shutdown registration
  app/                        Express app, composition root, routes, workers
  config/                     validated environment, database, redis, jwt, cors, logger, swagger
  shared/                     domain kernel, errors, middleware, cache, queue, health
  modules/auth                credentials, sessions, refresh tokens, Google OAuth
  modules/users               user entity, profile updates, listing, soft delete
  modules/roles               roles, permissions, assignment rules
  database/migrations         schema changes
  database/seeders            idempotent RBAC seed
  database/seed-data          SQL helpers (not loaded as Umzug seeders)
  database/factories          test/dev user builder
  jobs/                       email notification processor
  queues/                     BullMQ email queue
  events/                     in-process event dispatcher
tests/unit
tests/integration
tests/helpers                 service bootstrap and the test application
```

Empty folders are not part of the tree. A file exists only when it has a caller.

## Technology stack

- Node.js 22+ and TypeScript strict mode
- Express 4 REST API under `/api/v1`
- PostgreSQL with Sequelize 6, Umzug migrations, and seeders
- Zod 4 request and environment validation
- JWT access tokens (HS256 by default, RS256 when PEM keys are set)
- Opaque refresh tokens stored as HMAC-SHA256 hashes
- Argon2id via `@node-rs/argon2`
- Google OAuth 2.0 via `google-auth-library`
- Redis, BullMQ, and Redis-backed rate limits
- Pino structured logs
- OpenAPI 3 and Swagger UI
- Jest and Supertest
- Helmet, CORS allowlist, request size limits
- Docker multi-stage image and Docker Compose for local services
- GitHub Actions for format, lint, typecheck, tests, build, and `npm audit --audit-level=high`

## Prerequisites

- Node.js 22 or newer and npm
- PostgreSQL 16+ (or Docker Compose)
- Redis 6.2+ (BullMQ requirement)

Integration tests on a machine without those services can start an embedded PostgreSQL instance and a local `redis-server` binary. See [Running tests](#running-tests).

## Installation

```bash
npm ci
cp .env.example .env
```

Replace every placeholder in `.env` before starting the process. Staging and production reject placeholder secrets, `COOKIE_SECURE=false`, and Argon2 parameters below memory cost 19456 and time cost 2.

## Environment configuration

`src/config/env.ts` validates `process.env` at startup and fails the process when a required value is missing or unsafe. Business modules import the typed `AppConfig`. They do not read `process.env`.

| Variable                                                                             | Purpose                                                                   |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `NODE_ENV`                                                                           | `development`, `test`, `staging`, or `production`                         |
| `PORT`                                                                               | HTTP port                                                                 |
| `APP_URL`                                                                            | Public application origin                                                 |
| `API_PREFIX`                                                                         | Version prefix, default `/api/v1`                                         |
| `DATABASE_URL`                                                                       | PostgreSQL URL                                                            |
| `DATABASE_SSL`                                                                       | `true` enables TLS with certificate verification                          |
| `DATABASE_POOL_*`, `DATABASE_CONNECTION_TIMEOUT_MS`, `DATABASE_STATEMENT_TIMEOUT_MS` | Pool and statement limits                                                 |
| `REDIS_URL`                                                                          | Redis URL (`redis://` or `rediss://`)                                     |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`                                            | HMAC secrets, at least 32 characters                                      |
| `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`                                    | Durations such as `15m` and `7d`                                          |
| `JWT_ISSUER`, `JWT_AUDIENCE`                                                         | Access-token checks                                                       |
| `JWT_ACCESS_PRIVATE_KEY`, `JWT_ACCESS_PUBLIC_KEY`                                    | Optional PEM pair. Both or neither. Enables RS256                         |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`                    | Google OAuth                                                              |
| `OAUTH_SUCCESS_REDIRECT_URL`, `OAUTH_FAILURE_REDIRECT_URL`                           | Optional browser redirects. Tokens are not placed in the URL              |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI`                 | Optional. All three enable the Spotify Web API proxy                      |
| `SPOTIFY_SUCCESS_REDIRECT_URL`, `SPOTIFY_FAILURE_REDIRECT_URL`                       | Optional browser redirects after linking Spotify. Tokens stay off the URL |
| `CORS_ORIGINS`                                                                       | Comma-separated origins. `*` is rejected                                  |
| `LOG_LEVEL`                                                                          | Pino level                                                                |
| `ARGON2_MEMORY_COST`, `ARGON2_TIME_COST`, `ARGON2_PARALLELISM`                       | Argon2id parameters                                                       |
| `TRUST_PROXY`                                                                        | Hop count, `0`–`5`. Never boolean `true`                                  |
| `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `COOKIE_DOMAIN`                                 | Refresh and OAuth-state cookies                                           |
| `RATE_LIMIT_*`                                                                       | Window, global/login/register/refresh/join ceilings, Redis key prefix     |
| `BODY_LIMIT`                                                                         | JSON body limit, default `2mb`                                            |
| `SHUTDOWN_TIMEOUT_MS`                                                                | Graceful shutdown budget                                                  |
| `WORKERS_ENABLED`                                                                    | Start the BullMQ worker in this process                                   |
| `SWAGGER_ENABLED`                                                                    | Serve `/api-docs`. Defaults on only in development                        |
| `REFRESH_REUSE_GRACE_MS`                                                             | Concurrent-refresh grace window. `0` disables it                          |
| `PERMISSION_CACHE_TTL_SECONDS`                                                       | RBAC cache TTL. `0` disables the cache                                    |
| `BULLMQ_*`                                                                           | Attempts, backoff, concurrency, job timeout                               |
| `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD`                                            | Optional bootstrap admin. Both or neither                                 |

`.env.example` contains placeholders only. Do not commit a real `.env`.

## Docker setup

Compose reads settings from `.env`. The API container receives that file, then replaces `DATABASE_URL` with the PgBouncer hostname and `REDIS_URL` with the Redis hostname. Commands run on your machine, including migrations, keep using the direct Postgres URL in `.env`.

The API image is a multi-stage Node 22 Alpine build. The runtime stage drops development dependencies, runs as the non-root user `app`, and uses `tini` so `SIGTERM` reaches Node. `.env` is not copied into the image. The image also does not include the TypeScript source, so `npm run db:migrate` and `npm run db:seed` are run on the host, not inside the API container.

Start Docker Desktop and wait until the engine is running before any `docker` command.

### 1. Create `.env`

From the project directory:

```bash
copy .env.example .env
```

On macOS or Linux, use `cp .env.example .env`.

Then edit `.env`:

- Replace `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` with two different random strings of at least 32 characters.
- Keep `NODE_ENV=development` and `COOKIE_SECURE=false` for local HTTP.
- `POSTGRES_PASSWORD` must be the same password as the one inside `DATABASE_URL`.
- `DATABASE_URL` must use `localhost` and `POSTGRES_PUBLISH_PORT`. The example is `localhost:5432` and database `promptify`.
- Leave `POSTGRES_HOST=postgres` and `PGBOUNCER_HOST=pgbouncer`. Those names work only on the Docker network. The API connects to PgBouncer. PgBouncer connects to Postgres.
- Optional admin account: set both `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` in `.env`. The password must be at least 12 characters and include a lowercase letter, an uppercase letter, a number, and a symbol. If the password contains `$`, wrap it in single quotes.

`POSTGRES_PUBLISH_PORT` defaults to `5432`. If the Windows service `postgresql-x64-18` is running, it already owns that port and pgAdmin will open the wrong server. Stop that service, or set `POSTGRES_PUBLISH_PORT` to a free port and use the same port in `DATABASE_URL`.

### 2. Start PostgreSQL, PgBouncer, and Redis

```bash
docker compose up -d postgres pgbouncer redis
docker compose ps
```

Wait until all three services are `healthy`. Postgres is published on `POSTGRES_PUBLISH_PORT` (`5432`) for pgAdmin and migrations. PgBouncer is published on `PGBOUNCER_PUBLISH_PORT` (`6432`). Redis is published on `REDIS_PORT` (`6379`).

PgBouncer uses transaction pooling. Many API connections share a smaller set of Postgres connections (`PGBOUNCER_DEFAULT_POOL_SIZE`). Do not point `npm run db:migrate`, `npm run db:seed`, or pgAdmin at port `6432`. Schema changes and an interactive session need a direct Postgres connection.

### 3. Install dependencies, migrate, and seed

These commands run on the host and use `DATABASE_URL` from `.env`.

```bash
npm ci
npm run db:migrate
npm run db:seed
```

`db:migrate` creates the tables. A second run prints nothing when the schema is already current. `db:seed` inserts the `user` and `admin` roles. It creates the administrator only when both admin variables are set, and it prints `Administrator account created.` The API refuses to start until the roles exist.

### 4. Build and start the API

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f api
```

Leave the log stream with Ctrl+C. The containers keep running.

Open:

- API: `http://localhost:3000`
- Liveness: `http://localhost:3000/health/live`
- Readiness: `http://localhost:3000/health/ready`
- Swagger: `http://localhost:3000/api-docs`

Readiness is ready when `postgres`, `redis`, and `queue` are `up`.

### 5. View tables in pgAdmin

Register a server with:

| Field                | Value                                                       |
| -------------------- | ----------------------------------------------------------- |
| Host                 | `127.0.0.1`                                                 |
| Port                 | `POSTGRES_PUBLISH_PORT` from `.env` (`5432` in the example) |
| Maintenance database | `promptify`                                                 |
| Username             | `POSTGRES_USER` from `.env`                                 |
| Password             | `POSTGRES_PASSWORD` from `.env`                             |

Open **Databases → promptify → Schemas → public → Tables**. Right-click **users** and choose **View/Edit Data → All Rows**. Clicking the table name shows columns, not rows. The database named `postgres` does not contain these tables.

From the terminal:

```bash
docker compose exec postgres psql -U postgres -d promptify -c "\dt"
docker compose exec postgres psql -U postgres -d promptify -c "SELECT id, email, name, status FROM users;"
```

Change `-U postgres` and `-d promptify` if `POSTGRES_USER` or `POSTGRES_DB` in `.env` is different.

### Everyday commands

```bash
docker compose ps
docker compose logs -f api
docker compose logs -f postgres
docker compose logs -f redis
docker compose restart api
docker compose stop
docker compose start
docker compose down
docker compose up -d --build
```

`docker compose down` stops the containers and keeps the database volume. `docker compose up -d` brings them back with the same data.

Rebuild only the API after a code change:

```bash
docker compose up -d --build api
```

Run the API on the host instead of in Docker, while Postgres and Redis stay in Compose:

```bash
npm run dev
```

### Reset the database

Postgres applies `POSTGRES_USER` and `POSTGRES_PASSWORD` only the first time the volume is created. Changing either value in `.env` does not update an existing volume. To start over:

```bash
docker compose down -v
docker compose up -d postgres redis
npm run db:migrate
npm run db:seed
docker compose up -d --build api
```

`down -v` deletes the Postgres and Redis volumes.

### Production note

This Compose file is for local HTTP. A real deployment sets `NODE_ENV=production` and `COOKIE_SECURE=true`, terminates TLS in front of the API, and runs `npm run db:migrate` once per release rather than from every replica.

## Database migrations

Schema changes live in `src/database/migrations` and run through Umzug. The application never calls `sequelize.sync()`, including `alter` and `force`.

Timestamp columns are `timestamptz` (`timestamp with time zone`). PostgreSQL stores those instants in UTC. Sequelize sets every connection to `UTC`, the API returns dates as ISO-8601 strings with a `Z` suffix, and the Docker image sets `TZ=UTC`. A plain `timestamp` column, if one is introduced, is converted by migration `20261206000003-enforce-timestamptz`. pgAdmin may still display a time in your local zone; the stored value remains UTC.

```bash
npm run db:migrate
npm run db:migrate:undo
```

`db:migrate:undo` reverts the last migration. Review it before using it against a shared database.

## Seeders

```bash
npm run db:seed
npm run db:seed:undo
```

`db:seed` applies `src/database/seeders`, which inserts the `user` and `admin` roles and the permissions below with `ON CONFLICT` so it can be repeated. It then creates an admin user only when both `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` are set, and only if that email is not already present. Startup fails if the system roles are missing, with the message to run `npm run db:seed`.

Seeded permissions:

- `users:read`
- `users:create`
- `users:update`
- `users:delete`
- `roles:manage`

The `user` role has none of these. The `admin` role has all of them. Registration always assigns `user`. A client cannot send a role on register; unexpected fields are rejected.

## Starting the application

```bash
npm run db:migrate
npm run db:seed
npm run dev
```

`npm run dev` runs `tsx watch src/main.ts`. Production:

```bash
npm run build
npm start
```

`npm start` runs `node dist/main.js`. Serve one replica, or several behind a proxy with `TRUST_PROXY` set to the number of trusted hops. Point every replica at the same PostgreSQL and Redis. Run migrations from one job, not from every replica.

## Running tests

```bash
npm run test:unit
npm run test:integration
npm run test
npm run test:coverage
```

Unit tests mock infrastructure. Integration tests boot the real Express app, PostgreSQL, Redis, and the email worker. They load `.env.test`.

- CI provides PostgreSQL 16 and Redis 7 as service containers. Workflow environment variables are already set, and dotenv does not override them.
- On a workstation, `tests/helpers/ensure-services.ts` uses the configured URLs when they are reachable. Otherwise it starts embedded PostgreSQL from `scripts/start-test-postgres.mjs` (port `54330` in `.env.test`) and, if present, a `redis-server` binary under `.redis/`. Those directories are gitignored.
- Tests truncate application tables and re-seed RBAC. Do not point `.env.test` at a development or production database.
- `REFRESH_REUSE_GRACE_MS=0` and `PERMISSION_CACHE_TTL_SECONDS=0` in the test env so reuse detection and role changes are immediate.
- Coverage thresholds are 55% statements, functions, and lines, and 45% branches. `main.ts`, migration scripts, and the OpenAPI document are excluded from collection.

Google integration tests replace `GoogleOAuthClient` with a fake at the composition root. They exercise state cookies, callback validation, unverified email rejection, and account linking. They do not call Google.

## API documentation

Swagger UI is served at `/api-docs` when `SWAGGER_ENABLED` is not explicitly disabled. The default is on in development and off otherwise. Set `SWAGGER_ENABLED=true` to expose it in another environment, and protect that route at the proxy if the documentation should not be public.

The OpenAPI document describes bearer authentication, bodies, errors, pagination, and the permission required by each protected route. The document is generated from `src/config/swagger.ts` and should be updated in the same change as a route contract.

Health routes sit outside the API rate limiter:

| Method | Path            | Behavior                                                                                               |
| ------ | --------------- | ------------------------------------------------------------------------------------------------------ |
| GET    | `/health`       | Alias of readiness                                                                                     |
| GET    | `/health/live`  | Process is up. No dependency checks                                                                    |
| GET    | `/health/ready` | PostgreSQL `authenticate`, Redis `PING`, and queue ping when workers are enabled. `503` when not ready |

Responses do not include connection strings or credentials.

## Authentication flow

| Method | Path                           | Auth                                            |
| ------ | ------------------------------ | ----------------------------------------------- |
| POST   | `/api/v1/auth/register`        | Public, registration rate limit                 |
| POST   | `/api/v1/auth/login`           | Public, login rate limit                        |
| POST   | `/api/v1/auth/refresh`         | Refresh cookie or JSON body, refresh rate limit |
| POST   | `/api/v1/auth/logout`          | Bearer access token                             |
| POST   | `/api/v1/auth/logout-all`      | Bearer access token                             |
| GET    | `/api/v1/auth/me`              | Bearer access token                             |
| GET    | `/api/v1/auth/google`          | Starts Google OAuth                             |
| GET    | `/api/v1/auth/google/callback` | Google redirect                                 |

Passwords must be 12–128 characters and include a lowercase letter, an uppercase letter, a digit, and a symbol. Emails are trimmed and stored lowercase. Duplicate active emails return 409. Unknown emails and wrong passwords both return `401` with `Invalid email or password`. The hasher still runs Argon2 once in those cases, using a dummy hash generated at startup when the account has no password. Suspended accounts return 403. Soft-deleted accounts behave as unknown.

Access tokens are short-lived JWTs. Verification fixes the algorithm, issuer, audience, and expiry. Claims are `sub` (user id) and `sid` (session id). Each authenticated request loads that session and rejects it when it is revoked or expired, so logout takes effect before the access token expires. Set both PEM variables to sign with RS256. Otherwise the access token uses HS256 with `JWT_ACCESS_SECRET`. Prefer RS256 when you can distribute the public key to other verifiers. Keep the private key only on the issuer. A staging or production process logs a warning when it is still on HS256.

The refresh token is a 32-byte random value. PostgreSQL stores HMAC-SHA256 of that value, keyed with `JWT_REFRESH_SECRET`. The raw token is set as the `refresh_token` cookie: `HttpOnly`, `SameSite` from configuration, `Secure` when `COOKIE_SECURE=true` or when the environment is staging/production, path `/api/v1/auth`. The JSON body also returns the refresh token for non-browser clients. Do not store it in `localStorage`. A browser client should rely on the cookie and omit the JSON field from any script-readable storage.

## Refresh token rotation

`POST /api/v1/auth/refresh` loads the hashed token with `FOR UPDATE` inside a transaction.

1. The replacement row is inserted first, because `replaced_by_id` is a foreign key to `refresh_tokens.id`.
2. The current row is updated only where `revoked_at` is still null. That conditional update is the concurrency guard.
3. The winner returns a new access token and a new refresh token. Session expiry is not extended.
4. If the conditional update loses, the session and its active refresh tokens are revoked and the request fails with 401.

Presenting a token that was already rotated, outside the grace window, is reuse. The whole session is revoked, including the replacement token. A second in-flight refresh that arrives within `REFRESH_REUSE_GRACE_MS` of a successful rotation (default 10 seconds) is rejected as already rotated and does not revoke the family. Set the grace to `0` when you want every replay to revoke the session. Logout revokes the current session. Logout-all revokes every session for the user.

## Google OAuth setup

1. In Google Cloud Console, create an OAuth client of type Web application.
2. Add `GOOGLE_CALLBACK_URL` as an authorized redirect URI. The local default is `http://localhost:3000/api/v1/auth/google/callback`.
3. Put the client id and secret in the environment. They are never written to logs or API responses.
4. Call `GET /api/v1/auth/google`. The response redirects to Google and sets an `oauth_state` cookie, `HttpOnly`, `SameSite=lax`, path `/api/v1/auth/google`, TTL 10 minutes.
5. The callback checks that cookie against the `state` query parameter, then verifies the Google ID token: signature, issuer (`accounts.google.com` or `https://accounts.google.com`), audience (the configured client id), and `email_verified`.
6. An existing `oauth_accounts` row is matched on `(provider, provider_user_id)`, not on email. A verified email can link a Google identity to an existing local user only when that user has no different Google subject already. A conflicting subject returns 409.
7. New Google users are created without a password and receive the `user` role.
8. If the success redirect is unset, the callback returns the same JSON token payload as login. If it is set, the refresh cookie is set and the browser is redirected with no tokens in the query string. Failures redirect to `OAUTH_FAILURE_REDIRECT_URL?error=oauth_failed` when that URL is set.

## Spotify

Spotify does not sign users into Promptify. A signed-in user links a Spotify account, and the API forwards the personal-tier [Spotify Web API](https://developer.spotify.com/personal/documentation/web-api).

1. In the Spotify dashboard, add `SPOTIFY_REDIRECT_URI`. Locally that is `http://localhost:3000/api/v1/spotify/callback`.
2. Set `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, and `SPOTIFY_REDIRECT_URI` together. Leave them empty to start without Spotify. Calls then return 409 with `Spotify is not configured`.
3. `POST /api/v1/spotify/connect` returns `authorizationUrl`. The state is stored in Redis for 10 minutes and can be used once.
4. Spotify calls `GET /api/v1/spotify/callback`. Tokens are saved on `spotify_connections` and are not included in API responses. Optional success and failure redirects also omit tokens.
5. `GET /api/v1/spotify/operations` lists every mirrored operation. Call the Spotify path under `/api/v1/spotify`, for example `GET /api/v1/spotify/search?q=miles&type=track`.
6. A playlist cover is `PUT /api/v1/spotify/playlists/{playlist_id}/images` with JSON `{ "imageBase64": "..." }`. The service sends Spotify a JPEG of at most 256KB.
7. Access tokens refresh on their own. `DELETE /api/v1/spotify/connection` removes the link. Spotify calls are limited to 120 per 15 minutes per user.

## RBAC implementation

Tables: `users`, `roles`, `permissions`, `user_roles`, `role_permissions`.

A user may have many roles. A role may have many permissions. `authenticate` verifies the access token and the live session, then loads roles and permissions from PostgreSQL. An optional Redis cache (`cache:auth:permissions:<userId>`) stores that profile until `PERMISSION_CACHE_TTL_SECONDS`. Cache failures are ignored and the database is used. The cache is deleted when a role is assigned, removed, or the user is deleted. JWT claims are not used for authorization. Client-supplied role or permission fields are not trusted.

- `authorizeRoles(...)` allows the request when the user has any listed role.
- `authorizePermissions(...)` allows the request when the user has every listed permission.

Assigning a role requires `roles:manage`, and the actor must already hold every permission that role grants. The last active admin cannot be removed or deleted. Users cannot delete themselves.

| Method | Path                              | Rule                                               |
| ------ | --------------------------------- | -------------------------------------------------- |
| GET    | `/api/v1/users`                   | `users:read`                                       |
| GET    | `/api/v1/users/:id`               | Self, or `users:read`                              |
| PATCH  | `/api/v1/users/:id`               | Self, or `users:update`. Body is `{ "name" }` only |
| DELETE | `/api/v1/users/:id`               | `users:delete`, not self                           |
| GET    | `/api/v1/roles`                   | `roles:manage`                                     |
| GET    | `/api/v1/permissions`             | `roles:manage`                                     |
| POST   | `/api/v1/users/:id/roles`         | `roles:manage`. Body `{ "role": "<role name>" }`   |
| DELETE | `/api/v1/users/:id/roles/:roleId` | `roles:manage`                                     |

List query: `page`, `limit` (max 100), `sortBy` (`createdAt`, `updatedAt`, `name`, `email`), `sortOrder` (`ASC` or `DESC`), `search`, `status` (`active` or `suspended`). Sort and filter fields are allowlisted. Search wildcards are escaped before the bound `ILIKE` pattern.

Soft delete sets `deleted_at` and `status=deleted`, revokes sessions, and hides the row from normal queries. The unique index is `lower(email) WHERE deleted_at IS NULL`, so the email can be registered again as a new user id. There is no recovery of the deleted account.

## Redis and BullMQ

The application Redis client uses a small retry budget. BullMQ uses a separate connection with `maxRetriesPerRequest: null`, which the library requires.

`RedisCache` implements `get`, `set`, `delete`, and `deleteByPrefix` (SCAN). Keys are prefixed with `cache:`. TTLs are required on `set`. Permission profiles are the only cached authorization data. Refresh tokens and access tokens are not cached.

If Redis is down, cache reads and writes fail open (the caller hits PostgreSQL). Rate limiting fails closed (`passOnStoreError: false`), so a Redis outage rejects limited routes instead of disabling the limit. Readiness then returns 503.

The example queue is `email-notifications`. Registration publishes `user.registered` after commit. The handler enqueues a welcome job with id `welcome-email-<userId>`. BullMQ rejects `:` in job ids. The processor acquires a Redis `SET NX` key for seven days, logs the user id and job type, and releases the key if processing throws. It does not send email. Attempts, exponential backoff, and concurrency come from `BULLMQ_*`. The worker races the handler against `BULLMQ_JOB_TIMEOUT_MS`; the timer fails the job attempt but does not cancel the underlying promise. Enqueue failures are logged and do not fail registration.

Set `WORKERS_ENABLED=false` on API replicas that should not consume jobs, and run at least one process with workers enabled. Do not replace this queue with an in-memory queue for work that must survive a restart.

## Logging

Pino writes JSON in every environment except development, where `pino-pretty` is used. Each request line includes the request id, method, path without the query string, status, and duration. `/health` is skipped.

`X-Request-Id` is accepted when it is a UUID of at most 128 characters. Otherwise the server generates one, stores it in `AsyncLocalStorage`, echoes it on the response, and includes it in `meta.requestId`.

Redaction covers passwords, access and refresh tokens, authorization headers, cookies, OAuth codes and secrets, and database URLs. Do not add those fields to log statements.

## Error handling

Operational errors extend `AppError`:

| Class                 | Status | Code                   |
| --------------------- | ------ | ---------------------- |
| `ValidationError`     | 400    | `VALIDATION_ERROR`     |
| `AuthenticationError` | 401    | `AUTHENTICATION_ERROR` |
| `AuthorizationError`  | 403    | `AUTHORIZATION_ERROR`  |
| `NotFoundError`       | 404    | `NOT_FOUND`            |
| `ConflictError`       | 409    | `CONFLICT`             |
| `DatabaseError`       | 503    | `DATABASE_ERROR`       |
| `RateLimitError`      | 429    | `RATE_LIMITED`         |
| `InternalServerError` | 500    | `INTERNAL_ERROR`       |

```json
{
  "success": false,
  "message": "Resource not found",
  "error": { "code": "NOT_FOUND", "details": null },
  "meta": { "requestId": "request-id" }
}
```

Success responses use `success`, `message`, `data`, and `meta` (`requestId` and optional `pagination`). Controllers return DTOs. Sequelize models are not serialized.

Zod errors become validation details. Sequelize unique and foreign-key errors become 409 with field names, not values or SQL. Connection failures become 503. Malformed JSON and oversized bodies are mapped. Unknown errors become 500. Stack traces, SQL, and connection strings are logged server-side and omitted from the response. Development may include the internal message for non-operational errors. Production does not.

Async route handlers are wrapped with `asyncHandler` because this project uses Express 4. Unmatched routes return the same error envelope with 404.

## Graceful shutdown

`src/main.ts` registers `SIGTERM`, `SIGINT`, `uncaughtException`, and `unhandledRejection`. Shutdown runs once. The sequence stops the HTTP server, waits for in-flight requests until `SHUTDOWN_TIMEOUT_MS`, closes workers and queues, closes Redis, closes PostgreSQL, flushes logs, and exits. A timeout exits 1. Fatal errors are logged and are not swallowed. Uncaught exceptions and unhandled rejections start shutdown with a non-zero status.

In Kubernetes, set `terminationGracePeriodSeconds` above `SHUTDOWN_TIMEOUT_MS`, and send `SIGTERM`. Do not use `docker stop --time 0`. The image entrypoint is `tini` so the Node process receives the signal.

## Deployment considerations

- Run `npm run db:migrate` and `npm run db:seed` as a release step, once per deploy.
- Set `TRUST_PROXY` to the exact number of reverse-proxy hops. A wrong value lets clients spoof the address used for rate limits.
- Put TLS at the proxy. Set `COOKIE_SECURE=true` and `NODE_ENV=production`.
- Use a least-privilege PostgreSQL role that can read and write the application tables and run migrations from a separate role if you split duties.
- Set `DATABASE_SSL=true` when the database is not on a private network.
- Provide RS256 keys when other services must verify access tokens.
- Restrict `/api-docs` if it is enabled.
- Scale the API horizontally only with a shared Redis. Rate-limit keys and BullMQ state live there.
- The CI workflow does not deploy. Add a separate workflow that reads deployment secrets from the platform, not from this repository.

## Security checklist

- Helmet sets conservative headers. Content Security Policy is disabled only while Swagger UI is enabled, because Swagger UI needs inline assets. Helmet does not, by itself, prevent XSS in an application that reflects HTML.
- CORS is an allowlist with credentials. `*` is invalid.
- JSON writes require `application/json`. Body size defaults to 2mb so a full doodle fits.
- `x-powered-by` is disabled.
- Global, login, registration, refresh, and couple-join rate limits use Redis. Login and registration keys combine the normalized client IP and the email. Couple joins are limited to 10 attempts per 15 minutes per user. The `::ffff:` prefix is stripped so IPv4-mapped addresses do not bypass the key.
- Queries go through Sequelize bindings. List sorting and filtering use allowlists. User-controlled strings are not concatenated into SQL. Sequelize does not make a hand-written `sequelize.query` safe if you interpolate input into it.
- Passwords are Argon2id. Refresh tokens are random and stored only as hashes. Rotation uses a conditional update. Reuse revokes the session.
- OAuth state is a cookie checked on the callback. Google ID tokens are verified for signature, issuer, audience, and verified email. Linking uses the Google subject.
- Spotify tokens and cover images are redacted from logs. The connection status route does not return them. Spotify OAuth state is single-use and stored in Redis.
- Profile update schemas are strict. Roles, password hashes, and status cannot be patched through the profile route.
- Role assignment cannot grant permissions the actor does not already have.
- Production and staging reject placeholder secrets and weak Argon2 settings.
- Tests cover invalid credentials, privilege escalation, refresh reuse, suspended accounts, mass assignment, and error redaction.
- `npm audit --audit-level=high` runs in CI. See the limitations for the remaining moderate advisories.

## How to create a new module using this architecture

The Products module below is a guide. It is not implemented in this repository. Add it only when a product catalog is a real requirement.

Dependency direction for a `products` module:

```text
presentation/routes.ts
  → presentation/validators.ts          (Zod schemas, no domain imports required)
  → presentation/controllers.ts
      → application/use-cases/create-product.ts
          → domain/entities/product.ts
          → domain/repositories/product-repository.ts   (interface only)
  → infrastructure/persistence/repositories/sequelize-product.repository.ts
      implements the repository interface
      → infrastructure/persistence/mappers/product.mapper.ts
      → infrastructure/persistence/models/product.model.ts
```

Allowed imports:

- Presentation may import its controller, validators, shared middleware, and the use case.
- The use case may import the domain entity, the repository interface, shared `UnitOfWork`, and a DTO mapper.
- The domain entity may import the shared `Entity` base and `DomainException`. It must not import Sequelize or Express.
- The Sequelize repository may import the model, the mapper, the domain entity, and the repository interface.
- The controller must not import the model or the repository class.

Files to add:

1. `src/modules/products/domain/entities/product.ts` — `Product.register` checks invariants (non-empty name, non-negative price in integer minor units) and throws `DomainException`.
2. `src/modules/products/domain/repositories/product-repository.ts` — `save`, `findById`, `list` on the domain type. Accept an optional `PersistenceContext`.
3. `src/modules/products/application/dto/product.dto.ts` — the JSON shape. No `passwordHash`-style persistence fields, and no Sequelize instance.
4. `src/modules/products/application/use-cases/create-product.ts` — open `unitOfWork.execute`, call `Product.register`, `repository.save`, return the DTO. Persistence errors that mean "duplicate sku" become `ConflictError`.
5. `src/database/migrations/<timestamp>-create-products.ts` — UUID primary key, unique sku, price as integer, timestamps, indexes. Do not call `sync`.
6. `src/modules/products/infrastructure/persistence/models/product.model.ts` — Sequelize model. Register it from `initializeModels` and export it only to infrastructure.
7. `src/modules/products/infrastructure/persistence/mappers/product.mapper.ts` — `toDomain` and `toPersistence`.
8. `src/modules/products/infrastructure/persistence/repositories/sequelize-product.repository.ts` — implement the interface. Pass `unwrapTransaction(ctx)` into queries.
9. `src/modules/products/presentation/validators/product.validators.ts` — Zod schema. Infer the TypeScript type with `z.infer`.
10. `src/modules/products/presentation/controllers/product.controller.ts` — read `req.validated`, call the use case, `sendSuccess`.
11. `src/modules/products/presentation/routes/product.routes.ts` — `authenticate`, `authorizePermissions('products:create')`, `validate`, `asyncHandler`.
12. Wire the repository, use case, and controller in `src/app/container.ts`, and mount the router in `src/app/register-routes.ts`.
13. Add the permission in a seeder, grant it to `admin` only, and document it in `src/config/swagger.ts`.
14. Unit-test the entity and use case with an in-memory repository. Integration-test the route against PostgreSQL with an authorized and an unauthorized caller.

A change that only adds a column belongs in a new migration plus the model, mapper, entity, and DTO. It does not belong in the controller.

## Commands

```bash
npm ci
npm run dev
npm run build
npm start
npm run typecheck
npm run lint
npm run format:check
npm run test:unit
npm run test:integration
npm run test:coverage
npm run db:migrate
npm run db:seed
```

## Limitations and external configuration

The automated checks that passed while this tree was built: unit tests, integration tests (registration, login, refresh rotation, refresh reuse, logout, Google callback boundary, RBAC, user CRUD, validation, errors, request ids, rate limiting, the welcome job, Swagger, and health), `tsc`, ESLint, Prettier, the production build, and `npm audit --audit-level=high`.

What is still required before calling a deployment production-ready:

- Run migrations from the host with `npm run db:migrate`. The API image does not include the TypeScript migrate command.
- Google sign-in needs a real OAuth client. The HTTP flow is tested with a fake client injected at the port. The live token exchange is implemented and not called in tests.
- The email worker records an idempotent log. Connect it to a mail provider before relying on it for delivery.
- Access tokens use HS256 until both PEM keys are configured.
- Refresh tokens are returned in JSON as well as the cookie. Browser apps must not copy that field into `localStorage`.
- `npm audit` still reports moderate issues in Jest's dependency tree and in the `uuid` package used by Sequelize. `npm audit fix --force` would downgrade Sequelize and is not applied. Review those advisories on a schedule.
- Compose uses development settings so cookies work on local HTTP. Production must set `NODE_ENV=production` and `COOKIE_SECURE=true` behind TLS.
- Soft-deleted users are not recoverable. Re-registration creates a new id.
- The job timeout does not abort work already running inside the timeout race.
