# `check` runs everything a pull request must pass; CI runs it too.
# `pr` runs `check`, pushes the current branch and opens its pull request.
# `terraform plan` is not in `check`: HCP Terraform plans every pull request
# itself and reports the result as a check on it.

API_IMAGE ?= idle-moments-api:local

.PHONY: install build typecheck lint test docker-build terraform-fmt terraform-validate terraform-plan check pr

install:
	pnpm install --frozen-lockfile

build:
	pnpm build

# Type checks and type-aware lint rules resolve workspace packages through
# their build output, so build first.
typecheck: build
	pnpm typecheck

lint: build
	pnpm lint

test: build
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

# Changes reach main only through pull requests. After the merge, HCP
# Terraform applies and the deploy workflow ships the API; never from here.
pr:
	@branch="$$(git branch --show-current)"; \
	if [ "$$branch" = "main" ]; then \
	  echo "You are on main: create a branch first." >&2; exit 1; \
	fi; \
	if ! git diff --quiet || ! git diff --cached --quiet; then \
	  echo "Commit or stash your changes first: only commits are pushed." >&2; exit 1; \
	fi
	$(MAKE) check
	git push --set-upstream origin "$$(git branch --show-current)"
	@if gh pr view --json url --jq .url > /dev/null 2>&1; then \
	  echo "Pull request updated: $$(gh pr view --json url --jq .url)"; \
	else \
	  gh pr create --base main --fill; \
	fi
