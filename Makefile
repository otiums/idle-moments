# `check` runs everything a pull request must pass; CI runs it too.
# `pr` runs `check`, pushes the current branch and opens its pull requests.
# `terraform plan` is not in `check`: HCP Terraform plans every pull request
# itself and reports the result as a check on it.

API_IMAGE ?= idle-moments-api:local
BRANCH := $(shell git branch --show-current)
# Branches `make pr` opens a pull request into, one each, titled "[<base>] <branch>".
# Only main for now; a develop branch would be added here.
PR_BASES ?= main

.PHONY: install db-up db-down build typecheck lint test docker-build terraform-fmt terraform-validate terraform-plan check pr

install:
	pnpm install --frozen-lockfile

# Postgres 18 for local development and tests (compose.yaml), on port 54329.
db-up:
	docker compose up --detach --wait db

db-down:
	docker compose down

build:
	pnpm build

# Type checks and type-aware lint rules resolve workspace packages through
# their build output, so build first.
typecheck: build
	pnpm typecheck

lint: build
	pnpm lint

test: build db-up
	pnpm test

docker-build:
	docker build -f apps/api/Dockerfile -t $(API_IMAGE) .

terraform-fmt:
	terraform -chdir=terraform fmt -check -recursive

terraform-validate:
	terraform -chdir=terraform init -backend=false -input=false > /dev/null
	terraform -chdir=terraform validate

# A speculative plan in HCP Terraform, to try a change before pushing it.
# It never changes anything. Needs `terraform login` with access to otiums.
terraform-plan:
	terraform -chdir=terraform init -input=false
	terraform -chdir=terraform plan -input=false

check: install lint typecheck test docker-build terraform-fmt terraform-validate
	@echo "make check: everything passed"

# Changes reach main only through pull requests. After the merge, HCP
# Terraform applies and the deploy workflow ships the API; never from here.
pr:
	@if [ -z "$(BRANCH)" ]; then \
	  echo "No branch checked out: create a branch first." >&2; exit 1; \
	fi
	@for base in $(PR_BASES); do \
	  if [ "$$base" = "$(BRANCH)" ]; then \
	    echo "You are on $(BRANCH): create a branch first." >&2; exit 1; \
	  fi; \
	done
	@if ! git diff --quiet || ! git diff --cached --quiet; then \
	  echo "Commit or stash your changes first: only commits are pushed." >&2; exit 1; \
	fi
	$(MAKE) check
	git push --set-upstream origin "$(BRANCH)"
	@for base in $(PR_BASES); do \
	  url="$$(gh pr list --head "$(BRANCH)" --base "$$base" --state open --json url --jq '.[0].url // empty')"; \
	  if [ -n "$$url" ]; then \
	    echo "[$$base] pull request updated: $$url"; \
	  else \
	    gh pr create --base "$$base" --head "$(BRANCH)" --title "[$$base] $(BRANCH)" \
	      --body "$$(git log --no-merges --format='- %s' "origin/$$base..HEAD")"; \
	  fi; \
	done
