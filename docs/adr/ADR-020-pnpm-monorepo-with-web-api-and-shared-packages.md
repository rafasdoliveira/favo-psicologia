# ADR-020 · Keep the web app, the API and the shared contract in one pnpm monorepo

- **Status:** accepted
- **Date:** 2026-12-14
- **Deciders:** project owner
- **Proposed by:** @rafasdoliveira
- **Accepted by:** @rafasdoliveira, 2026-12-17
- **Related:** #3, ADR-021, [C2 · Containers](../architecture/c2-containers.md)

## Context

favo-psicologia has a React web app and an API that change together: almost every user story touches a screen and an endpoint, and both need the same contract (request and response shapes). The prototype `psycho` kept them in two folders with separate `package.json` files and npm, with no shared types, and the frontend redeclared by hand what the API returned. The project process (specs, ADRs, hooks, CI, the AI agents' rules) lives in this repository and applies to both sides.

## Decision

- One repository with pnpm workspaces (`pnpm-workspace.yaml`): `apps/web`, `apps/api` and `packages/shared`. The pnpm version is pinned in `packageManager` in the root `package.json`.
- `packages/shared` holds the API contract types and the zod schemas of its inputs, with their pt-BR messages, so the API and the forms validate with the same rules; `apps/web` and `apps/api` import from it and never from each other. It is built to `dist` as ESM by `prepare` on `pnpm install`, and the CommonJS API loads it through Node's `require` of ES modules (Node 24.9+).
- The root scripts (`pnpm lint`, `typecheck`, `test`, `build`) run the script of every package, and CI runs them once for the whole workspace.
- Dependency build scripts only run for the packages listed in `allowBuilds` (pnpm 11).

## Alternatives considered

- **Two repositories (web and API):** every story would need two branches, two PRs and a contract published between them; the process files would be duplicated.
- **npm workspaces, as in the prototype:** works, but installs are slower, it hoists undeclared dependencies (a package can import what it did not declare) and it has no equivalent to `allowBuilds`.
- **Turborepo or Nx on top of pnpm:** caching and task graphs pay off with many packages; with three, plain `pnpm -r` is enough.

## Consequences

- **We gain:** a change to the contract breaks the type check of both sides in the same PR; one install, one CI job, one set of rules.
- **We pay:** pnpm is one more tool for whoever clones the project (Node's npm does not install it); CI runs everything on every PR, even when only one side changed.
- **Revisit when:** CI gets slow enough to need filtering or caching by package, or a part of the system needs its own release cycle.
- **Rule in the code:** `pnpm-workspace.yaml`, `package.json` (`packageManager`, scripts), "Structure" in `AGENTS.md`, the `node-project` job in `.github/workflows/ci.yml`.
