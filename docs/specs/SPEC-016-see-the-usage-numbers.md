# SPEC-016 · See the usage numbers of the platform

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-17
- **Date:** 2026-12-17
- **User story:** US-008 (#18)
- **Issue:** #80
- **Type:** feat
- **Area:** `apps/api` (`platform-admin`), `packages/shared`, `apps/web` (page `/admin/usage`)
- **Source:** US-008 (#18); code of `apps/api` and `apps/web` (checked on 2026-12-17)
- **Related ADRs:** ADR-023, ADR-026 (proposed)

## Problem

Whoever runs the platform does not know how many people use it nor whether the use grows. Finding out today means querying the database by hand, where patient data is one query away.

## Users

- **Platform admin** (SPEC-014): looks at the numbers now and then, on a computer.

## Contracts and integrations

Depends on SPEC-014. The route below is created by this spec and requires the access token of a platform admin.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/platform-admin/usage` | `{ accounts, activeAccounts, appointments: [{ month, count }] }`: the totals of now, and the appointments of each of the last 12 months, the current one included |

- **Accounts** are all the ones of SPEC-014's list; **active** are the ones not deactivated, whether or not they were used lately.
- **Appointments of a month** are those that started in it, in Brasília time, up to now, in every account, without the cancelled ones. `month` is `YYYY-MM`.

Web route: `/admin/usage`. "Uso" in the admin's menu leads to it.

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

- **AC-1** · Given accounts, active and deactivated, when `/admin/usage` opens, then it shows "Contas" with the number of all of them and "Contas ativas" with the number of the active ones.
- **AC-2** · Given appointments in several accounts, when `/admin/usage` opens, then "Atendimentos por mês" shows a table with the last 12 months, the current one first, each with the month as "dezembro de 2026" and the sum of every account.
- **AC-3** · Given appointments cancelled, or that did not start yet, then they are not counted, and the current month is marked "até agora".
- **AC-4** · Given an appointment at 22:30 of the last day of a month in Brasília, which is already the next month in UTC, then it counts in the month of Brasília.
- **AC-5** · Given a month without appointments, or a platform without any account, then the numbers are 0 and no month is missing.
- **AC-6** · Given the answer of the route, then it has only the fields of the contract above: no name, `id`, type, amount, or number by account, psychologist or patient.
- **AC-7** · Given a psychologist, when the route is called with her token, then the API answers 403 "Você não tem acesso a esta área."; without a valid token, 401 "Entre para continuar.".
- **AC-8** · Given no connection, a network failure or a 5xx answer, when the numbers do not load, then "Algo deu errado. Tente novamente em instantes." is shown with "Tentar novamente".

## Out of scope

- Accounts: SPEC-014. Tickets: SPEC-015.
- Numbers by account, of patients or of money, accounts created per month and who used the system lately.
- Charts, a choice of period and exporting.

## Risks and questions

Proposed by the agent and confirmed by the owner at the approval (2026-12-17); none blocks AC-1:

- **Only appointments that already started count (AC-3):** a series scheduled for the whole year would otherwise look like use. The number of a past month can still change, when an appointment is cancelled or recorded later.
- With very few accounts, the total comes close to the number of one psychologist. It tells how much she works, never about whom, so it stays within ADR-023.
- ADR-023 says that the admin routes query only account, user and ticket data, and also that the admin sees aggregate usage numbers. This route is the one exception: it counts appointments and reads no other attribute of them.

## Implementation

Branch `80-see-the-usage-numbers`. Tests: `apps/api/test/platform-admin-usage.e2e-spec.ts` (e2e) and `apps/web/src/pages/admin/UsagePage.test.tsx` (web), besides the ones named in the table.

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | e2e · AC-1; web · AC-1 | ✅ |
| AC-2 | e2e · AC-2 (2); web · AC-2 | ✅ |
| AC-3 | e2e · AC-3; web · AC-3 | ✅ |
| AC-4 | e2e · AC-4 | ✅ |
| AC-5 | e2e · AC-5; unit · AC-5; web · AC-5 | ✅ |
| AC-6 | e2e · AC-6 | ✅ |
| AC-7 | e2e · AC-7 (2) | ✅ |
| AC-8 | web · AC-8 (3) | ✅ |

The "Uso" item of the menu is tested in `Dashboard.test.tsx` · SPEC-016.

Notes:

- The numbers are of the whole platform, and the other e2e files store accounts and appointments at the same time. So the tests of AC-1 to AC-5 read them before and after their own data inside one transaction with repeatable read, which is undone at the end: they see only what they stored.
- Counting the appointments goes beyond the data ADR-023 lets the admin routes query; ADR-026, proposed, records it.
- The months are counted in the database, by the start of the appointment in `America/Sao_Paulo`, from the first instant of the oldest month up to now.
- "A platform without any account" (AC-5) is proven by a unit test (`apps/api/src/platform-admin/usage.service.spec.ts`), and a month without appointments by the months of 1990 in the e2e, when there is no data of any test.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`
