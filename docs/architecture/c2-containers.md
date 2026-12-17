# C2 · Containers

- **Level:** 2 containers
- **Scope:** the whole system
- **Updated on:** 2026-12-17
- **Related:** ADR-020, ADR-021, ADR-024, ADR-025; [C1 · Context](c1-context.md), [C3 · API components](c3-api-components.md)

## Purpose

What runs separately in favo-psicologia, the technology of each part and how they talk, for someone about to change the code.

## Diagram

```mermaid
C4Container
  title Containers of favo-psicologia

  Person(user, "User", "Psychologist or platform admin; clinic owner and renter are planned")

  System_Boundary(favo, "favo-psicologia") {
    Container(web, "Web app", "React, Vite, TanStack Query", "Screens of every profile, in the browser")
    Container(api, "API", "NestJS, Prisma", "Business rules, authentication and authorization by account and role")
    ContainerDb(db, "Database", "PostgreSQL 17", "Accounts, sessions, patients, schedule, clinical records, finances and support tickets")
  }

  Boundary(local, "Development only") {
    Container(mailpit, "Mailpit", "axllent/mailpit", "Catches the e-mails sent locally")
  }

  System_Ext(calendar, "Google Calendar (planned)", "Calendar of each psychologist")
  System_Ext(resend, "Resend", "E-mail delivery")

  Rel(user, web, "uses", "HTTPS")
  Rel(web, api, "calls /api", "REST/JSON")
  Rel(api, db, "reads and writes", "SQL (Prisma, pg adapter)")
  Rel(api, calendar, "syncs appointments (planned)", "REST/JSON")
  Rel(api, resend, "sends e-mails in production", "HTTPS/JSON")
  Rel(api, mailpit, "sends e-mails in development", "HTTP/JSON")
```

## Elements

| Element | Kind | Technology | Responsibility | Where it lives |
| ------- | ---- | ---------- | -------------- | -------------- |
| Web app | Container | React 18, Vite 7, Tailwind, TanStack Query | Interface; hides what the profile cannot do, without being the access control | `apps/web` |
| API | Container | NestJS 12, Prisma 7 | Every rule and every access decision; `GET /health` and, under `/api`, the feature routes | `apps/api` |
| Database | Container | PostgreSQL 17 | Persistent data (no rooms or rentals yet, which are planned); schema and migrations only through Prisma | `apps/api/prisma/`, `docker-compose.yml` locally |
| Mailpit | Container (development only) | Mailpit | Catches the e-mails of `MAIL_DRIVER=mailpit` through its HTTP API, with the web interface on port 8025; never in production | `docker-compose.yml`, `apps/api/src/mail/` |
| Resend | External system | Resend e-mail API | E-mail delivery in production (`MAIL_DRIVER=resend`); locally the Mailpit container of `docker-compose.yml` replaces it, and the e2e tests use a fake | ADR-025, SPEC-001 |
| Google Calendar (planned) | External system | Google Calendar API | Optional calendar sync | After the MVP |

## Relationships worth a note

- In development the web dev server (port 5173) proxies `/api` to the API (port 3001); in production they may be on different domains, with `VITE_API_URL` and `CORS_ORIGIN`.
- `packages/shared` is not a container: it is a library of contract types compiled into the web app and the API.
- Where each container runs in production is not decided yet (AWS, probably); `deployment.md` comes with that ADR.
