# C3 · API components

- **Level:** 3 components
- **Scope:** the API container (`apps/api`)
- **Updated on:** 2026-12-30
- **Related:** ADR-021, ADR-022, ADR-023, ADR-024, ADR-025, ADR-030 (proposed); [C2 · Containers](c2-containers.md)

## Purpose

How a request goes through the API and which module holds each rule, for someone about to change a route: what runs before every controller, and what each feature module depends on.

## Diagram

```mermaid
C4Component
  title Components of the API

  Container(web, "Web app", "React, TanStack Query", "Calls /api with the access token")
  ContainerDb(db, "Database", "PostgreSQL 17", "Every table, through Prisma")
  System_Ext(mailer, "Resend / Mailpit", "E-mail delivery")

  Container_Boundary(api, "API") {
    Component(guards, "Global guards", "Nest APP_GUARD", "RateLimitGuard (@RateLimit per IP) and AccessTokenGuard (@Public, @For, @Auth)")
    Component(common, "common", "Nest module", "Error filter, SchemaValidationPipe with @favo/shared, RateLimiter, BackgroundWork")
    Component(auth, "auth", "Nest module", "Sign-up, sessions and refresh cookie, password reset and change")
    Component(features, "Feature modules", "Nest modules", "accounts, patients, appointments, billing, home, records, care, documents, clinics, rentals, support, reminders")
    Component(admin, "platform-admin", "Nest module", "Accounts, support tickets and usage numbers of the platform, without clinical data")
    Component(health, "health", "Nest module", "GET /health, public")
    Component(storage, "storage", "Nest module", "StorageService with the driver of the disk")
    Component(mail, "mail", "Nest module", "MailService with the Resend or Mailpit driver")
    Component(prisma, "prisma", "Global Nest module", "PrismaService, the only door to the database")
  }

  Rel(web, guards, "every request", "REST/JSON")
  Rel(guards, auth, "checks the access token with")
  Rel(guards, features, "lets through a user with an account")
  Rel(guards, admin, "lets through a platform admin")
  Rel(features, common, "validates input with")
  Rel(admin, common, "validates input with")
  Rel(auth, mail, "sends e-mails with")
  Rel(features, storage, "keeps the photos in")
  Rel(features, mail, "sends reminders, notices of cancellation and invitations with")
  Rel(auth, prisma, "reads and writes")
  Rel(features, prisma, "reads and writes, filtered by account")
  Rel(admin, prisma, "reads and writes, never patient or clinical content")
  Rel(health, prisma, "checks")
  Rel(prisma, db, "SQL", "pg adapter")
  Rel(mail, mailer, "sends", "HTTPS/JSON")
```

## Elements

| Element | Kind | Technology | Responsibility | Where it lives |
| ------- | ---- | ---------- | -------------- | -------------- |
| Global guards | Component | Nest `APP_GUARD` | `RateLimitGuard` limits the routes marked `@RateLimit`; `AccessTokenGuard` requires the access token on every route not marked `@Public()`, and `@For('platform-admin')` separates the admin's routes from the ones for who has an account | `apps/api/src/common/`, `apps/api/src/auth/` |
| common | Component | Nest module | The error filter (`{ message, fields? }` in pt-BR, generic 500), `SchemaValidationPipe`, the in-memory `RateLimiter` and `BackgroundWork` | `apps/api/src/common/` |
| auth | Component | Nest module | `/api/auth`: sign-up and e-mail confirmation, sign-in, refresh, sign-out and `me`, forgot and reset password (SPEC-001 to SPEC-003, ADR-024); `PasswordChangeService`, which `accounts` answers with (SPEC-018) | `apps/api/src/auth/` |
| Feature modules | Component | Nest modules | `accounts`, the data and the password of who is signed in (SPEC-018), `patients` (SPEC-004), `appointments` with the payments (SPEC-005 to SPEC-007), `billing` (SPEC-008), `home`, which reads all of them for the start page (SPEC-021), `records` with the anamnesis and the progress notes and their versions (SPEC-009 to SPEC-012), `care` with the contract, the goals and the closing (SPEC-025), `documents` with the psychological documents and the copy of the record (SPEC-026, SPEC-027), `clinics` with the place, the rooms and the renters of who sublets, with their invitations and the photos (SPEC-033, SPEC-035, SPEC-036), `rentals` with who has each room, when, and what is paid (SPEC-034), and with the search and the requests of who looks for one (SPEC-035), `support` (SPEC-013), and `reminders`, which every 5 minutes sends the e-mails of the sessions to come and receives the answers of its public links (SPEC-031, ADR-030 proposed); `accounts` and `billing` also prepare the receipts (SPEC-029), and `appointments` has the working hours and the blocks (SPEC-030); each service filters by the account from `@Auth()` (ADR-022) | `apps/api/src/<module>/` |
| platform-admin | Component | Nest module | Accounts and support tickets of every account (SPEC-014, SPEC-015), and the usage numbers: the appointments counted by month, nothing else read of them (SPEC-016, ADR-026 proposed); never reads patient data or clinical content (ADR-023) | `apps/api/src/platform-admin/` |
| health | Component | Nest module | `GET /health`, outside the `/api` prefix, answers whether the database is up | `apps/api/src/health/` |
| mail | Component | Nest module | `MailService`, with the driver chosen by `MAIL_DRIVER` (ADR-025) | `apps/api/src/mail/` |
| storage | Component | Nest module | `StorageService`, with the driver chosen by `FILES_DRIVER`: the disk, only for development and tests; the private bucket comes with the deploy (ADR-031, proposed) | `apps/api/src/storage/` |
| prisma | Component | Global Nest module | `PrismaService`, the generated client with the PostgreSQL adapter; only services use it | `apps/api/src/prisma/`, `apps/api/prisma/schema.prisma` |

## Relationships worth a note

- The feature modules and `platform-admin` depend only on `auth` (its decorators), `common`, `prisma` and, for `appointments`, `reminders` and `clinics`, `mail`, and, for `clinics`, `storage`: billing reads the appointments through Prisma, not through `AppointmentsService`. Five of them import another one's module, for a rule that has a single owner: `rentals` asks `clinics` for the addresses of the photos (SPEC-036), `billing` asks `accounts` for the fiscal data (SPEC-029), `reminders` asks `appointments` for its settings (SPEC-031), and `documents` and `records` ask `care` who may read a record (`RecordAccessService`), the first also for the care itself. `records` also locks an appointment as `appointments` does (`lock-appointment.ts`).
- The account of every query comes from the access token (`@Auth()`), never from the request; that, and the admin never reading patient or clinical content, is proven by e2e tests that try the forbidden access (`apps/api/test/`).
