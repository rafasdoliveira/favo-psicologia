# C1 · Context

- **Level:** 1 context
- **Scope:** the whole system
- **Updated on:** 2026-12-30
- **Related:** ADR-022, ADR-023, ADR-025; [C2 · Containers](c2-containers.md)

## Purpose

Who uses favo-psicologia and which external systems it talks to, for someone joining the project.

## Diagram

```mermaid
C4Context
  title Context of favo-psicologia

  Person(psychologist, "Psychologist", "Keeps patients, schedule, clinical records and the finances of her appointments")
  Person(owner, "Clinic owner", "Registers rooms, sublets their time and records what is paid")
  Person(renter, "Renter (planned)", "Books a room of a clinic, with her own account")
  Person(admin, "Platform admin", "Manages accounts and answers support tickets, without clinical data")

  System(favo, "favo-psicologia", "SaaS for psychologists: patients, schedule, records, finances and support; room sublets planned")
  System_Ext(calendar, "Google Calendar (planned)", "Calendar of each psychologist, after the MVP")
  System_Ext(resend, "Resend", "Sends the system's e-mails")

  Rel(psychologist, favo, "uses", "HTTPS")
  Rel(owner, favo, "uses", "HTTPS")
  Rel(renter, favo, "books rooms in", "HTTPS")
  Rel(admin, favo, "administers", "HTTPS")
  Rel(favo, calendar, "syncs appointments without clinical data", "REST/JSON")
  Rel(favo, resend, "sends sign-up and password e-mails, reminders and notices of cancelled sessions", "HTTPS/JSON")
```

## Elements

| Element | Kind | Technology | Responsibility | Where it lives |
| ------- | ---- | ---------- | -------------- | -------------- |
| Psychologist | Person | — | Sees patients; one person can also be a clinic owner or a renter | Glossary in `AGENTS.md` |
| Clinic owner | Person | — | Owns rooms and sublets them; one person can also be a psychologist | US-020, SPEC-032 to SPEC-034 |
| Renter (planned) | Person | — | Rents a room; a renter without an account is only a record kept by the owner and does not use the system | Glossary in `AGENTS.md` |
| Platform admin | Person | — | Runs the SaaS; never reads patient or clinical data | ADR-023 |
| favo-psicologia | System | NestJS, React, PostgreSQL | The whole product: today patients, schedule, records, finances, support and the platform admin | This repository |
| Resend | External system | Resend e-mail API | Delivers the e-mails of the system (confirmation, password reset, reminders, cancelled sessions), without clinical data | ADR-025, SPEC-001 |
| Google Calendar (planned) | External system | Google Calendar API | Optional calendar of each psychologist | After the MVP; the prototype used a single shared account, which is not carried over |

## Relationships worth a note

- The calendar integration will be connected per psychologist (OAuth) and the events carry no clinical data; the web app serves its own font (`@fontsource-variable/instrument-sans`), so the browser calls no external host.
