# syntax=docker/dockerfile:1

# Build from the repository root, so the workspace packages are in the context:
#   docker build -f apps/api/Dockerfile -t idle-moments-api .

ARG NODE_IMAGE=node:26-slim

FROM ${NODE_IMAGE} AS build
WORKDIR /repo

# Corepack no longer ships with Node: install the pnpm version the workspace pins.
COPY package.json ./
RUN npm install --global "$(node -p 'require("./package.json").packageManager')"

COPY pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter "@idle-moments/api..." build \
 && pnpm --filter @idle-moments/api deploy --prod /out

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out ./

# The commit SHA in deployed images; /healthz reports it.
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}

USER node
EXPOSE 8080
CMD ["node", "--enable-source-maps", "dist/main.js"]
