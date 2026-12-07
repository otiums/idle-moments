# Idle Moments: project specification

Baseline agreed with the project owner on 7 December 2026.

How to read this document:

- Plain statements are **decisions**. Do not change them without the owner's agreement.
- Items marked **Proposed** are sensible defaults that were never explicitly decided. Confirm them with the owner before building on them.
- Questions nobody has answered yet are collected in [section 12](#12-open-decisions).

When a decision changes, update this file in the same change.

## 1. Product

Idle Moments is a "DailyArt for music". Every day it presents one album or EP together with a written story about it.

Features of the first complete version:

- **Album of the day.** One album or EP per day, with cover, story and a way to listen.
- **Archive.** Every published album and every artist has its own page. Readers can browse all of them, not only today's.
- **Cross-links.** Album to artist, artist to their albums, related albums, previous and next day. Links inside a story lead to the page of the album or artist mentioned.
- **Accounts and favorites.** A reader can create an account and save favorite albums and artists. Working title of the section: "My Favorite Things".
- **Backoffice.** A separate app where editors create, edit, schedule and publish entries with an editor, without touching the repository. It is part of the first version, not a later add-on.

Later, not now: indexes by artist, genre and decade, search, PWA, rich text editor, native app, a team of editors.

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
| Google Cloud | organization `otiums`, project name "Idle Moments", project ID `otiums-idle-moments` |
| Neon | organization "Otium's", project `idle-moments`, project ID `raspy-frog-45337683`, region `aws-eu-central-1` (Frankfurt), Postgres 18, default branch `production` |
| Auth0 | tenant exists; name and region to be filled in by the owner |
| HCP Terraform | organization `otiums`, workspace `idle-moments`, connected to the repository through the HCP Terraform GitHub App (working directory `terraform`, auto-apply) |
| Google Cloud resources | region `europe-west3` (Frankfurt); Cloud Run service `idle-moments-api`; Artifact Registry repository `idle-moments` |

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
- **Proposed:** resolve the oEmbed data when an entry is saved in the backoffice and store the result (title, thumbnail URL), so the public build does not depend on Spotify being reachable.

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

- Astro, fully static output.
- At build time it reads the published entries from the API and generates every page.
- The build also emits static JSON (today's entry, the album list, each single entry) so a future native app can read the same content.
- The Spotify embed loads only on click.
- Favorites are the only part that talks to the API at run time, with the reader's Auth0 token.
- PWA support comes in the polish phase.

### 4.2 `apps/backoffice`: editorial app

- React single-page app, login with Auth0, route guards (a `RequireAuth` wrapper).
- List of entries with their status.
- Create and edit albums and artists.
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
  - `Auth/`: Auth0 access token decoder, middleware, roles
  - `Albums/`: entries, statuses, publication
  - `Artists/`
  - `Favorites/`
  - `Publishing/`: triggers the site build
  - `Config/`: environment configuration, validated at startup
  - `DB/`: Postgres client and migrations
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

API contracts and schemas for albums, artists and favorites, shared by the API and both frontends.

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
- The editorial role travels in the Auth0 access token.
- v1 needs one gate only: "can use the backoffice". The split between editor and admin comes later.

## 5. Repository layout

```
idle-moments/
├── apps/
│   ├── web/             # Astro: reads published entries from the API at build time
│   ├── backoffice/      # React: editorial app
│   └── api/             # Dockerfile; src/ below
│       ├── Auth/
│       ├── Albums/
│       ├── Artists/
│       ├── Favorites/
│       ├── Publishing/
│       └── Config/ DB/ Health/ IoC/ TestSupport/
├── packages/shared/     # schemas for albums, artists, favorites
├── terraform/           # cloud-run.tf, artifact-registry.tf, github-actions.tf, project.tf;
│   │                    # later auth0.tf, database.tf, dns.tf, secrets
│   └── bootstrap/       # one-time setup of the identity HCP Terraform runs as
├── docs/SPEC.md
├── Makefile             # build, lint, test, docker-build, terraform-fmt, terraform-validate, terraform-plan, check, pr
└── .github/
    ├── workflows/       # check-on-pr, deploy, daily-build
    └── scripts/         # wait-for-terraform.sh, used by deploy
```

`make check` is the single command that runs everything a pull request must pass, except `terraform plan`: HCP Terraform plans every pull request itself and reports it as a check (`make terraform-plan` runs a speculative plan locally). `make pr` runs `make check`, pushes the branch and opens one pull request into each branch listed in `PR_BASES`, titled `[<base>] <branch>`. For now `PR_BASES` is only `main`.

## 6. API

**Proposed** route sketch. The shape (REST, `/v1`, `/me/...`) is decided; the exact routes are a starting point.

| Audience | Routes |
|---|---|
| Public, no token | `GET /health`, `GET /v1/today`, `GET /v1/albums`, `GET /v1/albums/:slug`, `GET /v1/artists`, `GET /v1/artists/:slug` |
| Signed-in reader | `GET /v1/me/favorites`, `PUT /v1/me/favorites/:kind/:id`, `DELETE /v1/me/favorites/:kind/:id` |
| Editor | create, read, update for albums and artists including drafts; `POST` to trigger publishing |

Public routes return published entries only. Drafts and future scheduled entries never leave the API without an editor token.

## 7. Data model

Postgres. Decided tables and key fields:

- `artists`
- `albums`: artist foreign key, `status`, `publish_date`, `body`, `spotify_id`, `genres`
- relations between albums ("related albums")
- `favorites`: `user_sub`, `kind` (album or artist), target. A unique constraint prevents duplicates, and inserts use `INSERT ... ON CONFLICT DO NOTHING`.

Audit: each entry records who modified it last and when. There is no full revision history in v1.

**Proposed** details:

- A `slug` on albums and artists for URLs.
- `kind` (album or EP) and `release_year` on albums. The decade index derives from the year.
- `body` holds Markdown.
- At most one entry per `publish_date`.
- A dedicated database `idle_moments` and an application role with limited privileges, instead of the default `neondb` and its owner role.
- A `development` branch in Neon for local work, so tests never touch production data.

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
| Public site (and the backoffice, **Proposed**) | Cloudflare Workers static assets | Static asset requests are free |
| API | Google Cloud Run | Always-free tier, scales to zero. Keep minimum instances at 0 |
| API images | Google Artifact Registry | 0.5 GB of storage. An image is about 84 MB compressed |
| Database | Neon, Free plan | 1 GB per project, 100 CU-hours per month, pauses after 5 idle minutes, never bills overages |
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

- The Neon project was created by hand. Import it into Terraform; do not recreate it.
- Use the official provider `neondatabase/neon` (in beta at the time of writing).
- History retention on the Free plan is 6 hours. **Proposed:** a scheduled export of the database as a cheap backup, since entries are written by hand.

Google Cloud:

- Cloud Run and Artifact Registry run in `europe-west3` (Frankfurt), next to the database.
- Cloud Run: minimum 0 and maximum 1 instance, 1 vCPU and 256 MiB, CPU only during requests (request-based billing). The API is public through `invoker_iam_disabled`, not by granting `run.invoker` to `allUsers`.
- Artifact Registry keeps the three most recent images; a cleanup policy deletes the rest.
- No service account keys anywhere:
  - HCP Terraform authenticates with dynamic provider credentials. The identity it runs as (a workload identity pool and the `terraform` service account) cannot be created by Terraform itself, so the owner creates it once with `terraform/bootstrap/bootstrap-gcp.sh`.
  - GitHub Actions authenticates with Workload Identity Federation. Only the `main` branch of `otiums/idle-moments` can get a token, and the deployer service account has roles on single resources only.
- Terraform creates the Cloud Run service with a placeholder image and ignores later image changes; the `deploy` workflow rolls out new images.

**Proposed:**

- Hostnames: `idlemoments.otiums.io` for the site, plus one for the API and one for the backoffice. Check certificate coverage for multi-level names on Cloudflare before choosing `api.idlemoments.otiums.io` over a flat name such as `idlemoments-api.otiums.io`.

Workflows in `.github/workflows/`:

- `check-on-pr`: lint, tests, Docker build, `terraform fmt` and `terraform validate`.
- `deploy`: on merge to the main branch. When the merge changes `terraform/`, it waits for HCP Terraform to apply it, then rolls out the API with the Google identity read from the Terraform outputs.
- `daily-build`: scheduled build of the public site.

HCP Terraform runs plans and applies itself. The workspace is connected to the repository: it plans every pull request that changes `terraform/`, reports the result as the `Terraform Cloud/otiums/idle-moments` check, and auto-applies after the merge. Infrastructure and API live in one repository, so `deploy` waits for that apply: the API never ships before what it needs exists.

Changes reach production only through pull requests into `main`. The owner reviews the plan on the pull request; merging it is the approval to apply and deploy. Nobody applies or deploys from a laptop: HCP Terraform refuses applies from the command line on a workspace connected to a repository. There is no `develop` branch: it would only make sense with a staging environment (see section 12).

## 10. Build order

One step at a time. Each step ends with something that works online.

1. **Skeleton and infrastructure.** Monorepo, Terraform, pipeline, and the API's health endpoint reachable online.
2. **Content model and minimal backoffice.** API for albums and artists, simple forms, Markdown textarea.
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

## 11. Out of scope for v1

- Image and media upload
- Full revision history of entries
- Multiple editorial roles
- Push notifications
- Native app
- GraphQL, message queues, Kubernetes, multiple backend services

## 12. Open decisions

| Topic | Notes |
|---|---|
| Language of the site content | Italian, English or both: not decided |
| Time zone of "the day" | Not decided. **Proposed:** Europe/Rome |
| Hostnames | See section 9. Until then the API answers on its default `*.run.app` URL |
| Where the backoffice is hosted | **Proposed:** Cloudflare, like the public site |
| Rich editor | TipTap or Lexical, to be chosen in step 6 |
| License | None yet. The repository is public, so until one is chosen the code is visible but all rights are reserved. **Proposed:** MIT for the code; the stories live in the database, not in the repository |
| Auth0 names | To be filled in section 2 |
| Staging environment | None for now. Reconsider from step 2, with a `develop` branch and its own Cloud Run service, HCP workspace and Neon branch |
| Public name | Review "Idle Moments" before a real launch (section 2) |
