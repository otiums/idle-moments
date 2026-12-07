# Every target a pull request must pass is listed in `pr`.
# `terraform-plan` is not: it runs in HCP Terraform and needs credentials,
# so the check-on-pr workflow runs it as a separate job.

API_IMAGE ?= idle-moments-api:local

.PHONY: install build typecheck lint test docker-build terraform-fmt terraform-validate terraform-plan pr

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

# Needs `terraform login` and the one-time setup in terraform/bootstrap/README.md.
terraform-plan:
	terraform -chdir=terraform init -input=false
	terraform -chdir=terraform plan -input=false

pr: install lint typecheck test docker-build terraform-fmt terraform-validate
