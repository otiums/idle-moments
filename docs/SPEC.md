# Idle Moments: project specification

Baseline agreed with the project owner on 7 December 2026.

How to read this document:

- Plain statements are **decisions**. Do not change them without the owner's agreement.
- Items marked **Proposed** are sensible defaults that were never explicitly decided. Confirm them with the owner before building on them.
- Questions nobody has answered yet are collected in [section 12](#12-open-decisions).

When a decision changes, update this file in the same change.

## 1. Product

Idle Moments is a "DailyArt for music". Every day it presents one article: a written story about an album or EP, a song or an artist.

Features of the first complete version:

- **Article of the day.** One article per day, about an album or EP, a song or an artist, with cover, story and a way to listen.
- **Archive.** Every published article has its own page, and every artist has a page with their albums and songs. Readers can browse all of them, not only today's.
- **Cross-links.** Album to artist, artist to their albums and songs, song to its album, related articles, previous and next day. Links inside a story lead to the page of the album, song or artist mentioned.
- **Languages.** Articles are written in English first. The model supports translations of the same article into more languages.
- **Accounts and favorites.** A reader can create an account and save favorite albums and artists. Working title of the section: "My Favorite Things".
- **Backoffice.** A separate app where editors create, edit, schedule and publish entries with an editor, without touching the repository. It is part of the first version, not a later add-on.

Later, not now: indexes by artist, genre and decade, search, PWA, rich text editor, native app, more languages, more article types (for example playlists or genres).

Goals that shape every technical choice:

1. **Running cost as close to zero as possible.** Every service must fit in a free tier.
2. **Portfolio value.** The project is also shown to companies as proof of skills, so it uses professional tooling where it makes sense (infrastructure as code, managed auth, CI/CD).
3. **No complexity for its own sake.** Good technical depth, but one deployable backend and no platform machinery.

## 2. Names and identifiers

| Thing | Value |
|---|---|
| Product name | Idle Moments |
| Parent brand | Otium's (display name), `otiums` (identifier) |
| Domain | `otiums.io`, registered on Cloudflare |
| GitHub | organization `otiums` (Free plan), repository `otiums/idle-moments`, public since 7 December 2026 |
| License | MIT for the code (`LICENSE`, copyright "Otium's"). The album stories live in the database and are not covered |
| Google Cloud | organization `otiums`, project name "Idle Moments", project ID `otiums-idle-moments` |
| Neon | organization "Otium's", project `idle-moments`, project ID `raspy-frog-45337683`, region `aws-eu-central-1` (Frankfurt), Postgres 18, default branch `production`, database `idle_moments`, roles `idle_moments_migrator` and `idle_moments_app` |
| Auth0 | tenant `otiums` (EU), domain `otiums.eu.auth0.com`. API audience `https://idle-moments.otiums.io/api`, applications "Idle Moments Backoffice" (single-page) and "Terraform" (machine-to-machine, created by hand) |
| HCP Terraform | organization `otiums`, workspace `idle-moments`, connected to the repository through the HCP Terraform GitHub App (working directory `terraform`, auto-apply) |
| Google Cloud resources | region `europe-west3` (Frankfurt); Cloud Run service `idle-moments-api` and job `idle-moments-migrate`; Artifact Registry repository `idle-moments`; Secret Manager secrets `idle-moments-database-app-url` and `idle-moments-database-migrator-url` |

Notes:

- Otium's is a working brand, not a registered company. It is meant to host more apps later, all about people's passions.
- "Idle Moments" is a working name, after the Grant Green album. A London record shop uses the same name, so the public name must be reviewed before any real launch or trademark filing. Internal identifiers can stay as they are either way.
- All services are registered under the owner's personal account for now. Ownership can be transferred later.
- Account-level IDs (Cloudflare account, Google Cloud organization and billing) and every secret live in HCP Terraform variables or local untracked files. Never in this repository.

## 3. Content and rights rules

These are constraints, not preferences.

- **No audio files and no lyrics** are hosted, stored or reproduced.
- **Listening goes through the Spotify embed.** It needs no API key. Non-logged-in listeners get a preview of about 30 seconds, and the clip cannot be chosen. Load the embed only when the reader clicks, and always show an "Open in Spotify" link next to it.
- **Covers come from Spotify.** Use the artwork Spotify provides (the oEmbed endpoint returns title, embed HTML and a thumbnail when available). Show it unmodified, with Spotify attribution and a link back. Plan a neutral fallback for entries without a thumbnail. Do not download, edit or re-host cover art.
- **Do not use the Spotify Web API at runtime.** Its development mode is too restricted for this project.
- **Naming.** The app name must not begin with "Spot".
- Resolve the oEmbed data when an album, song or artist is saved in the backoffice and store the result (title, thumbnail URL), so the public build does not depend on Spotify being reachable. If Spotify does not answer, save anyway and try again on the next save.

## 4. Architecture

A modular monolith in a monorepo. One backend, two frontends, one database.

```
Reader ──> Static site (Astro, on Cloudflare) ──┐  build time: reads published entries
                                                │  run time: favorites only
Editor ──> Backoffice (React SPA) ──────────────┤
                                                v
                                   API (Node, Express, on Cloud Run)
                                                │
                              Auth0 (tokens) ───┤
                                                v
                                     Postgres (Neon)
```

### 4.1 `apps/web`: public site

- Astro, fully static output. Navigation through the archive should feel like an app: prefetched links and Astro's client router (view transitions). Interactive parts (favorites, later search and filters) are React components inside the pages.
- At build time it reads the published entries from the API and generates every page.
- The build also emits static JSON (today's entry, the album list, each single entry) so a future native app can read the same content.
- The Spotify embed loads only on click.
- Favorites are the only part that talks to the API at run time, with the reader's Auth0 token.
- PWA support comes in the polish phase.

### 4.2 `apps/backoffice`: editorial app

- React single-page app built with Vite: React Router, `@auth0/auth0-react`, react-hook-form with Zod, SWR for data fetching, Tailwind CSS.
- Login with Auth0, route guards (a `RequireAuth` wrapper). Sections are shown according to the permissions in the token (section 4.6).
- Hosted on Cloudflare Workers static assets.
- List of articles with their status.
- Create and edit artists, albums and songs, and the articles about them with their translations.
- Statuses: `draft`, `scheduled`, `published`, with a publish date.
- Preview of an entry before it goes live.
- A "Publish" button that triggers a build of the public site.
- Editor: a Markdown textarea first. A rich editor (TipTap or Lexical) comes in the polish phase.
- No image or media upload in v1.

### 4.3 `apps/api`: backend

- Node, TypeScript, Express, `tsyringe` for dependency injection.
- One container on Cloud Run.
- REST, versioned under `/v1`.
- Feature folders with tests next to the code they test:
  - `Auth/`: Auth0 access token decoder, middleware, permissions
  - `Catalog/`: artists, albums, songs, Spotify oEmbed
  - `Articles/`: articles, translations, statuses, publication
  - `Favorites/`
  - `Publishing/`: triggers the site build
  - `Config/`: environment configuration, validated at startup
  - `DB/`: Postgres client (`pg`), SQL migrations and the runner that applies them
  - `Health/`
  - `IoC/`: one module per feature, wired by a single `registerAllModules`
  - `TestSupport/`
- Expected failures are returned as `Result` values instead of thrown.
- TypeScript settings needed by `tsyringe`: `experimentalDecorators` and `emitDecoratorMetadata`.
- Express 5. Configuration is read from environment variables and validated with Zod.
- `GET /health` returns `{ "status": "ok", "version": "<commit SHA>" }`, so a deploy can be checked against the commit it shipped. Not `/healthz`: Google reserves some paths ending in "z" on Cloud Run's `run.app` URLs and answers them itself, so they never reach the container.
- Logs are JSON lines on standard output, with the `severity` and `message` fields Cloud Run understands.
- Docker image: `node:26-slim`, multi-stage build, runs as the non-root `node` user.

### 4.4 `packages/shared`

API contracts and schemas for the catalog, articles and favorites, shared by the API and both frontends.

### 4.5 Tooling

- Node 26 (the LTS release in December 2026), pinned in `.nvmrc` and `engines`.
- pnpm 12 workspaces, pinned in the `packageManager` field. Corepack no longer ships with Node, so pnpm is installed on its own.
- TypeScript 6 in strict mode. TypeScript 7 is out, but typescript-eslint does not support it yet: move when it does.
- Zod for the shared schemas and for configuration.
- Vitest for tests. It runs `tsyringe` constructor injection without extra plugins.
- ESLint with typescript-eslint (strict, type-aware rules) and Prettier. Prettier does not touch Markdown.
- Terraform 1.17, pinned in `.terraform-version`.

### 4.6 Identity and roles

- Auth0 issues the tokens. The API verifies the access token on every protected route.
- The user ID is always the `sub` of the verified token. It is never read from the URL or the body. Routes look like `/v1/me/favorites`.
- Access is decided by the permissions in the Auth0 access token, never by role names. Roles only group permissions:

  | Permission | editor | admin |
  |---|---|---|
  | `articles:read`, `articles:write` | yes | yes |
  | `articles:publish` (step 4) | yes | yes |
  | `admin`: sections reserved to admins | | yes |

- The owner is an admin. New admin-only features check `admin` or a more specific permission added then.
- Terraform manages the Auth0 configuration: the API, the backoffice application, roles and permissions. It authenticates to Auth0 as the machine-to-machine application "Terraform", which the owner created by hand with only the Management API permissions it needs; its credentials are variables of the HCP workspace.
- The API verifies access tokens itself with `jose`: RS256 signature against Auth0's published keys, issuer, audience and expiry. A missing or invalid token gets 401, a valid token without the needed permission gets 403.
- The audience `https://idle-moments.otiums.io/api` is a name, not a URL that must answer, so it does not change when hostnames are chosen.
- The backoffice keeps its session with rotating refresh tokens that expire: 15 days unused, 30 days at most.

## 5. Repository layout

```
idle-moments/
├── apps/
│   ├── web/             # Astro: reads published entries from the API at build time
│   ├── backoffice/      # React: editorial app
│   └── api/             # Dockerfile; src/ below
│       ├── Auth/
│       ├── Catalog/
│       ├── Articles/
│       ├── Favorites/
│       ├── Publishing/
│       └── Config/ DB/ Health/ IoC/ TestSupport/
├── packages/shared/     # schemas for the catalog, articles, favorites
├── terraform/           # cloud-run.tf, artifact-registry.tf, github-actions.tf, project.tf,
│   │                    # database.tf, secrets.tf; later auth0.tf, dns.tf
│   └── bootstrap/       # one-time setup of the identity HCP Terraform runs as
├── docs/SPEC.md
├── compose.yaml         # Postgres for local development and tests
├── Makefile             # db-up, db-down, build, lint, test, docker-build, terraform-fmt, terraform-validate, terraform-plan, check, pr
└── .github/
    ├── workflows/       # check-on-pr, deploy, daily-build
    └── scripts/         # wait-for-terraform.sh, used by deploy
```

`make check` is the single command that runs everything a pull request must pass, except `terraform plan`: HCP Terraform plans every pull request itself and reports it as a check (`make terraform-plan` runs a speculative plan locally). `make pr` runs `make check`, pushes the branch and opens one pull request into each branch listed in `PR_BASES`, titled `[<base>] <branch>`. For now `PR_BASES` is only `main`.

## 6. API

**Proposed** route sketch. The shape (REST, `/v1`, `/me/...`) is decided; the exact routes are a starting point.

| Audience | Routes |
|---|---|
| Public, no token | `GET /health`, `GET /v1/today`, `GET /v1/articles`, `GET /v1/articles/:id`, `GET /v1/artists/:slug`, `GET /v1/albums/:slug`, `GET /v1/songs/:slug` |
| Signed-in user | `GET /v1/me` (the user and their permissions), `GET /v1/me/favorites`, `PUT /v1/me/favorites/:kind/:id`, `DELETE /v1/me/favorites/:kind/:id` |
| Editor | `GET`, `POST` `/v1/editor/{artists,albums,songs,articles}`; `GET`, `PATCH` `/v1/editor/{artists,albums,songs}/:id`; `GET /v1/editor/articles/:id`; `PUT /v1/editor/articles/:id/translations/:locale`; later a `POST` to trigger publishing |

Public routes return published entries only. Drafts and future scheduled entries never leave the API without an editor token.

Editor routes (decided in step 2):

- They live under `/v1/editor/` and see drafts. Reading needs `articles:read`, writing `articles:write`. There is no deletion in v1.
- Invalid input gets 400 with the issues field by field; a slug, Spotify ID or publish date already used gets 409; a reference to an artist, album or song that does not exist gets 400 `invalid_reference`.
- `PATCH` changes only the fields it sends. A translation `PUT` writes the whole text of one language and answers 201 when it adds the language.
- Every write records the editor's `sub` and the time.

## 7. Data model

Postgres, database `idle_moments`. The model separates the **catalog**, facts about the music that are not translated, from **articles**, the stories that are translated and published.

Catalog:

- `artists`: name, `slug`, Spotify ID.
- `albums`: artist, title, `kind` (`album` or `ep`), `release_year`, `genres`, `slug`, Spotify ID.
- `songs`: artist, album (optional), title, `release_year`, `slug`, Spotify ID.
- Albums, songs and artists keep the Spotify oEmbed data resolved when they were saved: title and thumbnail URL.

Articles:

- `articles`: `type` (`album`, `song` or `artist`), the catalog item the article is about (exactly one, matching the type), `status` (`draft`, `scheduled`, `published`), `publish_date`. At most one article per `publish_date`, whatever its type: that is the article of the day.
- `article_translations`: the text of an article in one language: `locale` (a BCP 47 tag, `en` first), `title`, `body` (Markdown). One row per article and language.
- `article_relations`: related articles, chosen by the editor.

A new article type needs a new catalog table and a new value of `type`. A new language needs only new rows in `article_translations`. The decade index derives from `release_year`.

Later, in step 5: `favorites`: `user_sub`, `kind`, target. A unique constraint prevents duplicates, and inserts use `INSERT ... ON CONFLICT DO NOTHING`.

Audit: each row records who changed it last (the editor's `sub`) and when. There is no full revision history in v1.

Database access:

- The database `idle_moments` belongs to the role `idle_moments_migrator`, created by Terraform. Neon makes roles created through its API members of `neon_superuser`, with access to all data and the right to create roles, so this role is used only to run migrations.
- The API connects as `idle_moments_app`, created with SQL by the migration runner. It can only read and write the rows of the application tables. Terraform generates its password.
- Migrations are plain SQL files in `apps/api/src/DB/migrations`, applied in order by a small runner of our own and recorded in `schema_migrations`.

## 8. Publishing flow

The public site is static, so an entry appears only after a build runs.

1. An editor saves an entry as `draft`, then sets it to `scheduled` with a publish date, or publishes it at once.
2. A build includes entries that are `published`, plus `scheduled` entries whose date has arrived.
3. Two things start a build:
   - the `daily-build` workflow, on a schedule, so the album of the day goes live by itself;
   - the "Publish" button, through the API's `Publishing` module.

**Proposed:** the `Publishing` module starts the GitHub Actions workflow that builds and deploys the site.

## 9. Infrastructure, hosting and cost

Everything is described in `terraform/`, with state in HCP Terraform. Provider credentials are stored as HCP Terraform variables.

| Piece | Service | Free allowance relied on (as checked in December 2026) |
|---|---|---|
| Public site and backoffice | Cloudflare Workers static assets | Static asset requests are free |
| API | Google Cloud Run | Always-free tier, scales to zero. Keep minimum instances at 0 |
| API images | Google Artifact Registry | 0.5 GB of storage. An image is about 84 MB compressed |
| Database | Neon, Free plan | 1 GB per project, 100 CU-hours per month shared by all branches, pauses after 5 idle minutes, never bills overages |
| Database credentials | Google Secret Manager | 6 active secret versions and 10,000 access operations per month |
| Auth | Auth0, free plan | |
| Terraform state | HCP Terraform, free plan | Up to 500 resources |
| CI/CD | GitHub Actions | Free on public repositories |
| DNS, email forwarding | Cloudflare | Free. Forwarding for the domain is already set up |

Fixed cost: the `otiums.io` domain only.

Cost guards:

- Keep the container image registry clean (a cleanup policy that keeps only recent images).
- The Google Cloud project is on the free trial. When it is upgraded to a paid account, set a budget alert first.
- Anything that could leave a free tier must be flagged to the owner before it is created.

Neon specifics:

- The Neon project was created by hand. Terraform imports it as it is, with `prevent_destroy`, and ignores its settings: they stay managed in the Neon Console until we choose to manage them here.
- Use the community provider `kislerdm/neon`. The official `neondatabase/neon` is still in beta and does not return role passwords, so Terraform could not store the connection strings in Secret Manager. Reconsider it when it leaves beta and returns passwords.
- Local development and tests use Postgres 18 in Docker (`compose.yaml`, `make db-up`), not a Neon branch: tests stay fast and isolated, need no secret, and do not spend the compute hours that all branches share. A future staging environment gets its own Neon branch, `staging`.
- History retention on the Free plan is 6 hours. **Proposed:** a scheduled export of the database as a cheap backup, since entries are written by hand.

Google Cloud:

- Cloud Run and Artifact Registry run in `europe-west3` (Frankfurt), next to the database.
- Cloud Run: minimum 0 and maximum 1 instance, 1 vCPU and 256 MiB, CPU only during requests (request-based billing). The API is public through `invoker_iam_disabled`, not by granting `run.invoker` to `allUsers`.
- Artifact Registry keeps the three most recent images; a cleanup policy deletes the rest.
- No service account keys anywhere:
  - HCP Terraform authenticates with dynamic provider credentials. The identity it runs as (a workload identity pool and the `terraform` service account) cannot be created by Terraform itself, so the owner creates it once with `terraform/bootstrap/bootstrap-gcp.sh`.
  - GitHub Actions authenticates with Workload Identity Federation. Only the `main` branch of `otiums/idle-moments` can get a token, and the deployer service account has roles on single resources only.
- Terraform creates the Cloud Run service with a placeholder image and ignores later image changes; the `deploy` workflow rolls out new images.
- The database connection strings live in Secret Manager, written by Terraform, and Cloud Run reads them as environment variables.
- Migrations run in the Cloud Run job `idle-moments-migrate`: the API image with another command. `deploy` runs it before each rollout, so the credentials that can change the schema never leave Google Cloud.

**Proposed:**

- Hostnames, to be chosen in step 3: `idlemoments.otiums.io` for the site, plus one for the API and one for the backoffice. Check certificate coverage for multi-level names on Cloudflare before choosing `api.idlemoments.otiums.io` over a flat name such as `idlemoments-api.otiums.io`.

Workflows in `.github/workflows/`:

- `check-on-pr`: lint, tests, Docker build, `terraform fmt` and `terraform validate`.
- `deploy`: on merge to the main branch. When the merge changes `terraform/`, it waits for HCP Terraform to apply it. Then it builds the image, runs the migration job and rolls out the API, with the Google identity read from the Terraform outputs.
- `daily-build`: scheduled build of the public site.

HCP Terraform runs plans and applies itself. The workspace is connected to the repository: it plans every pull request that changes `terraform/`, reports the result as the `Terraform Cloud/otiums/idle-moments` check, and auto-applies after the merge. Infrastructure and API live in one repository, so `deploy` waits for that apply: the API never ships before what it needs exists.

Changes reach production only through pull requests into `main`. The owner reviews the plan on the pull request; merging it is the approval to apply and deploy. Nobody applies or deploys from a laptop: HCP Terraform refuses applies from the command line on a workspace connected to a repository. There is no `develop` branch: it would only make sense with a staging environment (see section 12).

## 10. Build order

One step at a time. Each step ends with something that works online.

1. **Skeleton and infrastructure.** Monorepo, Terraform, pipeline, and the API's health endpoint reachable online.
2. **Content model and minimal backoffice.** Catalog and articles in the database, the API to edit them, simple forms, Markdown textarea.
3. **Public site from the database.** Album page, artist page, cross-links.
4. **Publishing.** Statuses, scheduling, preview, "Publish" starts a build.
5. **Accounts and favorites.**
6. **Polish.** Rich editor, indexes by artist, genre and decade, search, PWA.

Done criteria for step 1 (**Proposed**):

- The monorepo installs and builds with one command.
- `apps/api` starts locally, validates its configuration, and answers on `/health`.
- `make check` passes locally and `check-on-pr` passes on a pull request.
- `terraform validate` passes and `terraform plan` runs against HCP Terraform.
- After the owner merges the pull request, HCP Terraform applies, `deploy` ships the API, and the API answers on `/health` from Cloud Run.

Done criteria for step 2:

- An editor signs in to the backoffice online with Auth0, creates and edits an artist, an album and an article about it with its English text, and the data is stored in Neon.
- The API's editing routes answer 401 without a token and 403 without the needed permission.

## 11. Out of scope for v1

- Image and media upload
- Full revision history of entries
- Roles beyond admin and editor
- Push notifications
- Native app
- GraphQL, message queues, Kubernetes, multiple backend services

## 12. Open decisions

| Topic | Notes |
|---|---|
| Time zone of "the day" | Not decided. **Proposed:** Europe/Rome |
| Hostnames | To be chosen in step 3 (section 9). Until then the API answers on its `*.run.app` URL and the backoffice on its `*.workers.dev` URL |
| Rich editor | TipTap or Lexical, to be chosen in step 6 |
| Staging environment | None for now. When needed: a `develop` branch, its own Cloud Run service and HCP workspace, and the Neon branch `staging` |
| Public name | Review "Idle Moments" before a real launch (section 2) |
