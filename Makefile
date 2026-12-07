# Every target a pull request must pass is listed in `pr`.

.PHONY: install build typecheck lint test pr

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

pr: install lint typecheck test
