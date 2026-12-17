# ADR-021 · Rewrite the API in NestJS with Prisma on PostgreSQL

- **Status:** accepted
- **Date:** 2026-12-14
- **Deciders:** project owner
- **Proposed by:** @rafasdoliveira
- **Accepted by:** @rafasdoliveira, 2026-12-17
- **Related:** #3, ADR-020, [C2 · Containers](../architecture/c2-containers.md)

## Context

The prototype's API is Express in plain JavaScript, with SQL written in each route, migrations run by hand in the Supabase SQL editor, the same access checks copied into every handler and no tests. The new product adds profiles (clinic owner, renter, platform admin), multi-tenant accounts and rules that cut across modules (who may read a clinical record), which the prototype's structure does not organize. The owner chose TypeScript with NestJS and PostgreSQL, and the frontend stays in React.

## Decision

- The API is NestJS 12 with TypeScript 6, compiled to CommonJS (`module: nodenext`), following the official application template: Nest's ESM-only packages are loaded through Node's `require` of ES modules, which Jest only supports natively from Node 24.9, so the project requires Node 24.9 or newer (`.nvmrc`, `engines`).
- One Nest module per domain context (`auth`, `accounts`, `patients`, `appointments`, `billing`, `records`, `clinics`, `rentals`, `support`, `platform-admin`); access rules live in guards and services, never only in the web app.
- PostgreSQL 17 through Prisma 7: the `prisma-client` generator writes the client to the `generated` folder of `apps/api/src/` (not versioned, created by `postinstall`), the connection uses the `@prisma/adapter-pg` driver adapter, and the schema changes only through `prisma migrate` with the migration versioned in the `migrations` folder of `apps/api/prisma/`.
- Tests with Jest and ts-jest (the official template's runner): unit tests next to the code and e2e tests with supertest against a real PostgreSQL (`docker-compose.yml` locally, a service container in CI).

## Alternatives considered

- **Keep Express and migrate it to TypeScript:** less to learn, but module boundaries, dependency injection and guards would have to be built by hand, and the prototype showed how quickly access checks drift between routes.
- **TypeORM or Drizzle instead of Prisma:** TypeORM's decorated entities mix persistence into the domain classes and its migrations need more care; Drizzle is lighter but leaves more conventions to the project. Prisma gives a declarative schema, versioned migrations and generated types.
- **Vitest in the API, as in the web:** one runner for the whole workspace, but Nest's decorators need an SWC transform under Vitest, outside the official template; Jest works with the template's configuration on Node 24.9 or newer.

## Consequences

- **We gain:** a structure where each context has its module, injected services that are easy to mock, migrations reviewed in the PR and types from the database to the response.
- **We pay:** two test runners in the workspace (Jest in the API, Vitest in the web); Prisma 7's generated client imports with `.js` extensions, which Jest only resolves through the `moduleNameMapper` in `apps/api/jest.config.js`; CommonJS output and Jest depend on `require(esm)`, so Node 24.9 or newer is required (on Node 22 Jest fails with "Must use import to load ES Module").
- **Revisit when:** Nest's template moves to ESM output or another runner, or a query need (reporting, heavy aggregation) does not fit Prisma and starts piling up raw SQL.
- **Rule in the code:** `apps/api/` (`nest-cli.json`, `tsconfig.json`, `prisma.config.ts`, `prisma/schema.prisma`, `jest.config.js`), "Stack", "Structure" and "Tests" in `AGENTS.md`.
