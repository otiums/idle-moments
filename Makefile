# Every target a pull request must pass is listed in `pr`.

API_IMAGE ?= idle-moments-api:local

.PHONY: install build typecheck lint test docker-build pr

install:
	pnpm install --frozen-lockfile

build:
	pnpm build

# Type checks resolve workspace packages through their build output, so build first.
typecheck: build
	pnpm typecheck

lint:
	pnpm lint

test: build
	pnpm test

docker-build:
	docker build -f apps/api/Dockerfile -t $(API_IMAGE) .

pr: install lint typecheck test docker-build
