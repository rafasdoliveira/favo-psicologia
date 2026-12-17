# ADR-026 · Let the platform admin count the appointments by month, and read nothing else of them

- **Status:** proposed
- **Date:** 2026-12-17
- **Deciders:** project owner
- **Proposed by:** @rafasdoliveira (written by the agent while implementing SPEC-016)
- **Accepted by:** —
- **Related:** SPEC-016 (#80), US-008 (#18), ADR-023

## Context

ADR-023 gives the platform admin "aggregate usage numbers without any patient attribute", and also says that the admin routes "query only account, user and ticket data". SPEC-016, approved by the owner, asks for the number of appointments of each of the last 12 months, summed over every account. Counting them needs a query on `appointments`, which ADR-023's second rule does not allow. The spec recorded the exception in its risks, but an accepted ADR is changed only by another ADR.

## Decision

- Besides account, user and ticket data, the admin routes may count appointments: `GET /api/platform-admin/usage` (`UsageService`) groups them by the month of their start in Brasília and returns only the count of each month, summed over every account.
- That query reads only the start and the status of an appointment, to leave out the cancelled ones and the ones that did not start yet. It reads no patient, type, fee, note or account of an appointment, and returns no number by account, psychologist or patient.
- Everything else of ADR-023 stands: no route returns patient data or clinical content to the admin.

This ADR replaces, when accepted, the sentence "query only account, user and ticket data" of ADR-023.

## Alternatives considered

- **Count only accounts and users:** keeps ADR-023 as it is, but does not say whether the platform is used, which is the problem of SPEC-016.
- **A count kept by the appointments module (a table of totals by month):** the admin would not touch `appointments`, but it adds a table that has to stay in step with every schedule, cancellation and correction, for the same number.

## Consequences

- **We gain:** the owner sees whether use grows without querying the database by hand, where patient data is one query away.
- **We pay:** one admin route reads a table with clinical neighbors; a change to it must keep the select limited to the count. With very few accounts, a month's total comes close to how much one psychologist works, never about whom.
- **Revisit when:** the admin needs another number about appointments (types, money, by account), which needs a new ADR.
- **Rule in the code:** `apps/api/src/platform-admin/usage.service.ts`; the AC-6 e2e test in `apps/api/test/platform-admin-usage.e2e-spec.ts`, which checks that the answer has only the totals and the count of each month.

---

Checklist before accepting:

- [x] The context makes sense without having been in the conversation
- [x] There is at least one real alternative, with the reason it was rejected
- [x] There is at least one negative consequence
- [x] The decision says where it is checked (test, lint, hook, AGENTS.md)
