# Code map

Where each thing lives, so the agent finds it without sweeping the repository. Update it in the same PR that creates, moves or removes files (AGENTS.md, "Structure").

One row per relevant file or folder, saying what it does in a few words. Test files and generated files are left out.

## Repository infrastructure

| Path                        | What it is                                                                       |
| --------------------------- | -------------------------------------------------------------------------------- |
| `AGENTS.md`                 | Rules for every AI agent; `CLAUDE.md` and `GEMINI.md` only import it             |
| `.agents/skills/`           | Skills (task scripts); `.claude/skills` is a link to this folder                 |
| `.claude/agents/`           | Subagents: `code-reviewer` and `test-writer`                                     |
| `.claude/`, `.codex/`, `.gemini/`, `.geminiignore` | Permissions of each AI tool, equivalent to each other     |
| `.githooks/`                | Git hooks (`commit-msg`, `pre-commit`, `pre-push`), enabled by `setup`           |
| `.github/workflows/`        | CI, PR conventions, PR labels, label sync, spec issues, user story numbers and release |
| `.github/ISSUE_TEMPLATE/`   | Issue templates: `user-story`, `feature`, `bug` and `task`                       |
| `.github/board.json`        | The GitHub Projects board: owner, number, columns and fields                     |
| `.github/labels.json`       | Every repository label (name, color, description)                                |
| `scripts/setup.mjs`         | Sets up the clone: hooks, the skills link and, if not chosen yet, the autonomy mode |
| `scripts/autonomy.mjs`      | The autonomy modes (supervised, autonomous) and their rules in the three AI tools |
| `.agents/autonomy.json`     | The autonomy mode the project chose (`null` until someone chooses)               |
| `scripts/git-conventions.mjs` | Commit, branch, PR title and target rules                                      |
| `scripts/block-secrets.mjs` | Blocks `.env`, keys and tokens in the commit                                     |
| `scripts/labels.mjs`        | Automatic PR labels and `labels.json` sync                                       |
| `scripts/spec-issues.mjs`   | Creates the issue of each approved spec, as a sub-issue of its user story        |
| `scripts/user-stories.mjs`  | Next `US-NNN` and numbering of the user stories opened without one               |
| `scripts/board.mjs`         | Moves issues on the board and fills in their fields                              |
| `scripts/version.mjs`       | Reads the project version, checks it on the PR to `main` and publishes the release |
| `scripts/github.mjs`        | GitHub API calls through `fetch`                                                 |
| `scripts/permissions.mjs`   | Checks that the three AI tools decide the same (`.agents/permissions.json`)      |
| `scripts/check-docs.mjs`    | Checks that every file cited in the documentation exists                         |
| `scripts/toml.mjs`          | Minimal TOML reader used by the scripts                                          |
| `scripts/apply-profile.mjs` | Applies a profile from `profiles/` to the AI tools, hooks, Dependabot and CI     |
| `profiles/`                 | Stack profiles (`node`, `python`, `java`) and the template to create others      |
| `.agents/permissions.json`  | Examples of the expected decision in the AI tools                                |
| `docs/`                     | Specs, architecture (C4), ADRs, postmortems, templates and these support documents |

## Project code

### Workspace

| Path                  | What it is                                                                 |
| --------------------- | -------------------------------------------------------------------------- |
| `package.json`        | Project version, pnpm version, the scripts that run in every package and lint-staged |
| `pnpm-workspace.yaml` | The workspace packages and the dependencies allowed to run build scripts   |
| `docker-compose.yml`  | Local PostgreSQL for development and the API e2e tests                     |
| `.env.example`        | Environment variables of the API and the web, without real values          |

### API (`apps/api`)

| Path                                  | What it is                                                         |
| ------------------------------------- | ------------------------------------------------------------------ |
| `apps/api/src/main.ts`                | Bootstrap: `/api` prefix (except `/health`), CORS, port              |
| `apps/api/src/app.module.ts`          | Root module: configuration, Prisma and the feature modules         |
| `apps/api/src/prisma/`                | `PrismaService` (Prisma client with the PostgreSQL adapter), global module |
| `apps/api/src/health/`                | `GET /health`: API up and database reachable                       |
| `apps/api/prisma/schema.prisma`       | Database schema; migrations in the `migrations` folder of `apps/api/prisma/` when the first model arrives |
| `apps/api/prisma.config.ts`           | Prisma CLI configuration (schema, migrations, `DATABASE_URL`)      |
| `apps/api/test/`                      | e2e tests and their Jest configuration                             |

### Web (`apps/web`, brought from the prototype)

| Path                              | What it is                                                             |
| --------------------------------- | ---------------------------------------------------------------------- |
| `apps/web/src/main.tsx`, `App.tsx` | Providers (TanStack Query, router, auth) and the routes                 |
| `apps/web/src/pages/`             | Login and the dashboard with the tabs of each module                   |
| `apps/web/src/components/`        | Screens of each module (appointments, patients, anamnesis, support, admin) |
| `apps/web/src/components/ui/`     | Base components (shadcn/ui style), sidebar and data table              |
| `apps/web/src/hooks/`             | TanStack Query hooks: `queries/`, `mutations/` and `queryKeys.ts`     |
| `apps/web/src/lib/api.ts`         | HTTP client of the API (the prototype's endpoints for now)            |
| `apps/web/src/lib/utils.ts`       | Formatting of money and dates, recurrence dates                        |
| `apps/web/src/contexts/AuthContext.tsx` | Session of the logged user                                       |
| `apps/web/src/types/`             | Types of the prototype's domain, including the anamnesis template    |

### Shared (`packages/shared`)

| Path                          | What it is                         |
| ----------------------------- | ---------------------------------- |
| `packages/shared/src/index.ts` | API contract types (`HealthResponse`) |
