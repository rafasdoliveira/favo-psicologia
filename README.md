# favo-psicologia

SaaS for psychologists: patients, schedule, clinical records (anamnesis and progress notes) and the finances of each appointment, plus room sublets for psychologists who own a clinic. It rebuilds the prototype `psycho`, whose business rules are the starting requirements.

> Early stage: the monorepo, CI and decisions are in place; features arrive one user story at a time. What is still in transition is in [`docs/agents/current-state.md`](docs/agents/current-state.md).

## Stack

React + Vite (`apps/web`), NestJS + Prisma (`apps/api`), PostgreSQL, shared contract types (`packages/shared`), in a pnpm monorepo. Details and the reasons in [`AGENTS.md`](AGENTS.md) and in [ADR-020](docs/adr/ADR-020-pnpm-monorepo-with-web-api-and-shared-packages.md) and [ADR-021](docs/adr/ADR-021-nestjs-prisma-and-postgresql-for-the-api.md).

## Running locally

Requirements: Node.js 22.12 or newer, pnpm 11 (`npm install --global pnpm@11`) and Docker.

```bash
node scripts/setup.mjs          # once per clone: git hooks and the AI tools' skills link
pnpm install                    # also generates the Prisma client
docker compose up -d            # PostgreSQL on localhost:5432
cp .env.example apps/api/.env   # then review the values
pnpm --filter @favo/api prisma:migrate
pnpm dev                        # API on http://localhost:3001, web on http://localhost:5173
```

`GET http://localhost:3001/health` answers `{"status":"ok","database":"up"}` when the API reaches the database.

## Checks

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm test:e2e                   # API against the database of docker-compose.yml
```

CI runs the same checks on every pull request (`.github/workflows/ci.yml`).

## How we work

Every change starts from a GitHub issue and its own branch from `develop`; features start as a user story (`US-NNN`) and a spec with acceptance criteria. Process, conventions and the rules for AI agents are in [`AGENTS.md`](AGENTS.md); specs, architecture (C4), decisions (ADRs) and postmortems are in [`docs/`](docs/README.md).
