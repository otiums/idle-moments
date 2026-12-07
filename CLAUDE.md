# Idle Moments

One album a day, with its story. A static public site, a REST API and an editorial backoffice, in one monorepo.

**Read `docs/SPEC.md` in full before planning or changing anything.** It is the source of truth for scope, architecture, constraints and build order. If a decision changes, update the spec in the same change.

## Working with the owner

- The owner writes in Italian: reply in Italian. Code, comments, commit messages and documentation stay in English.
- Work on one build-order step at a time (SPEC section 10). For anything larger than a small fix, propose a plan and wait for approval.
- Items marked "Proposed" in the spec, and everything in its "Open decisions" section, need the owner's confirmation before you build on them.
- Prefer the simplest solution that satisfies the spec. Do not add services, frameworks or infrastructure the spec does not list.
- Use a branch and a pull request for every change. Keep commits small.

## Hard rules

- Never commit secrets, tokens, connection strings or `.env` files. Do not print them in the chat either.
- Infrastructure is applied only by HCP Terraform, and the API deployed only by the `deploy` workflow, after the owner merges a pull request whose plan they reviewed. Never run `terraform apply` or deploy from a laptop, and never merge pull requests. `terraform fmt`, `validate` and `plan` are fine.
- Never create or change cloud resources outside that pipeline (for example the one-time bootstrap in `terraform/bootstrap/`) without the owner's explicit confirmation.
- Everything must stay inside free tiers. Flag anything that could cost money before creating it.
- Accounts, passwords and payments are handled by the owner, not by you.
- No audio files, no lyrics, no downloaded or edited cover art (SPEC section 3).
- Write all code from scratch. Do not copy code from other projects or depend on their private packages.
- The user ID comes from the `sub` of the verified token, never from the URL or the request body.

## Conventions

- TypeScript in strict mode everywhere.
- API: feature folders, tests next to the code, one `tsyringe` module per feature wired by `registerAllModules`, configuration validated at startup, expected failures returned as `Result` values.
- Backoffice: route guards around authenticated pages.
- Shared request and response schemas live in `packages/shared`.
- `make check` runs everything a pull request must pass. `make pr` runs it, pushes the branch and opens its pull requests.

## Commands

Requirements: Node 26, pnpm 12, Docker running (for the image and the local Postgres), Terraform through tfenv (`.terraform-version`).

- `pnpm install`: install the workspace.
- `make check`: everything a pull request must pass: lint, type check, tests, Docker build, `terraform fmt` and `validate`.
- `make pr`: `make check`, then push the branch and open one pull request into each branch in `PR_BASES` (only `main` for now), titled `[<base>] <branch>`. A pull request already open is reported, not duplicated.
- `pnpm build`, `pnpm test`, `pnpm lint`, `pnpm format`: one step at a time.
- `make db-up` / `make db-down`: start or stop Postgres 18 in Docker (port 54329). Tests create their own databases in it.
- `cp apps/api/.env.example apps/api/.env`, then `pnpm --filter @idle-moments/api migrate`: migrate the local database and create the API's role.
- `pnpm --filter @idle-moments/api dev`: run the API locally with reload, on http://localhost:8080/health.
- `pnpm --filter @idle-moments/api start`: run the built API.
- `make docker-build`: build the API image as `idle-moments-api:local`.
- `make terraform-plan`: a speculative plan in HCP Terraform. Needs `terraform login` with access to the `otiums` organization, and the setup in `terraform/bootstrap/README.md`.

gcloud has a configuration per project. Use `idle-moments` for this one (`gcloud config configurations activate idle-moments`), and check which one is active before any command.
