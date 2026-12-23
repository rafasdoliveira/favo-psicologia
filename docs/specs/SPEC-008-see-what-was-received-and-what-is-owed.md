# SPEC-008 · See what was received and what is owed

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-15
- **Date:** 2026-12-15
- **User story:** US-004 (#14)
- **Issue:** #47
- **Type:** feat
- **Area:** `apps/api` (new `billing` module), `packages/shared` (filters and types), `apps/web` (new `/finances` page and the patient page)
- **Source:** US-004 (#14); monthly summary and totals per patient of the prototype `psycho`
- **Related ADRs:** ADR-022, ADR-023

## Problem

With the fee and the payment on each appointment (SPEC-007), the psychologist still has to open them one by one to know how much she earned in a month and whom to remind about a pending payment. The prototype `psycho` had a summary of the current month only and added up the amounts per patient by name.

## Users

- **Psychologist with an account:** closes the month and checks who owes, a few times a month, on a computer or a phone. Sees only her own account (ADR-022).
- **Platform admin:** never sees these amounts, which name patients (ADR-023). The role does not exist yet (US-008), so the rule is proven through another account.

## Contracts and integrations

Both routes are created by this spec in `apps/api`. They require the access token (SPEC-002), and the account is always the one of the token. Amounts follow SPEC-007: text with two decimals, added up as exact decimals by the API, never by the screen.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/billing/summary?from=<YYYY-MM-DD>&to=<YYYY-MM-DD>&patientId=<id>` | Totals of the appointments in the period; without `from` and `to`, of all time (only with `patientId`) |
| GET | `/api/billing/appointments?from=&to=&patientId=&situation=<situation>&page=<n>&size=<n>` | The appointments behind the totals, sorted by the start, the oldest first; `page` and `size` as in SPEC-004; the answer carries the total number |

The period is of days in Brasília time, both included, at most 366 days, and looks at the **date of the appointment**, not of the payment.

**Situation**, calculated by the API from the payment status of SPEC-007:

| `situation` | Label | When | Total it enters |
| ----------- | ----- | ---- | --------------- |
| `paid` | Pago | Paid | Recebido |
| `due` | Pendente | Pending, and the session has already started | Pendente |
| `upcoming` | A realizar | Pending, and the session has not started yet | A realizar |
| `cancelled` | Cancelado | The appointment is cancelled | none |

An appointment without a fee or with the fee zero is counted as an appointment, but enters no total and has no situation (`situation: null`), unless it is cancelled.

Web routes, behind the sign-in: `/finances` (the sidebar's "Financeiro"), with `?month=<YYYY-MM>` or `?from=&to=`, `&situation=` and `&patientId=`; and a "Financeiro" section in the patient's page (SPEC-004).

## Acceptance criteria

**Month**

- **AC-1** · Given, in December 2026, two paid appointments of "180.00" and "150.50", one unpaid of "200.00" that already happened and one unpaid of "200.00" still to come, when the psychologist opens `/finances?month=2026-12`, then it shows "Recebido R$ 330,50", "Pendente R$ 200,00", "A realizar R$ 200,00" and "4 atendimentos".
- **AC-2** · Given `/finances` without a month, when it opens, then it shows the current month in Brasília time, and "Mês anterior" and "Próximo mês" change the month and the URL, so a reload shows the same.
- **AC-3** · Given a cancelled appointment in the month, paid or not, when the totals are calculated, then it enters none of them nor the number of appointments.
- **AC-4** · Given 3 paid appointments of "0.10" and one of "0.20", when the totals are calculated, then the received total is exactly "0.50".
- **AC-5** · Given an appointment of 2026-11-30 paid on 2026-12-05, when November and December are opened, then it is in November's "Recebido" and not in December's.
- **AC-6** · Given an appointment at 2027-01-01T01:00:00Z (22:00 of 31/12/2026 in Brasília), when December is opened in a browser in Lisbon, then it is in December, and not in January.
- **AC-7** · Given appointments without a fee in the month, when it is shown, then they are in the number of appointments and the page says "1 atendimento sem valor informado." (or "N atendimentos sem valor informado."), which is not shown when there is none; in the list they show "Valor não informado" in place of the amount and no situation label (with the fee zero, "Sem cobrança").

**Appointments and filters**

- **AC-8** · Given the month of AC-1, when the page is open, then the list under the totals shows each appointment with date, time, name shown of the patient, amount and the label of its situation, and choosing one opens `/schedule/<id>`.
- **AC-9** · Given that list, when "Pendente" is chosen in "Situação", then only the appointments `due` are listed and the totals stay those of the period; "Todas" removes the filter.
- **AC-10** · Given "Período personalizado" from 2026-12-01 to 2026-12-15, when it is applied, then the totals and the list consider only the appointments of those days, both included.
- **AC-11** · Given more than 10 appointments in the period, when the list is shown, then it has 10 per page (or 20 or 50, as she chooses; #125, it was 50 until then) with "Anterior" and "Próxima", and the totals are still of the whole period.
- **AC-12** · Given a period without appointments, when it is shown, then the totals are "R$ 0,00", the number is "0 atendimentos" and the list says "Nenhum atendimento neste período.".

**Patient**

- **AC-13** · Given "Maria Oliveira" with paid, unpaid and future appointments in several months, when her page is opened, then the "Financeiro" section shows "Recebido", "Pendente" and "A realizar" of all time.
- **AC-14** · Given the same patient with 2 unpaid appointments that already happened, when the section is shown, then it lists both, the oldest first, with date and amount, each leading to `/schedule/<id>`; future, paid and cancelled ones are not listed.
- **AC-15** · Given a patient who owes nothing, when the section is shown, then it says "Nenhum pagamento pendente.".
- **AC-16** · Given an inactive patient with an unpaid appointment, when her page or the month is opened, then the amount is still pending.
- **AC-17** · Given an unpaid appointment opened from `/finances`, when it is marked as paid (SPEC-007) and the psychologist goes back, then the totals and the list are already updated, without a reload.

**Errors and access**

- **AC-18** · Given a `from` after `to`, only one of them, a period over 366 days, or neither of them without a `patientId`, when it is sent, then the API answers 400 "Informe um período de até 366 dias."; for a date that is not real, "Informe uma data válida."; for an unknown `situation`, "Escolha uma situação válida.".
- **AC-19** · Given appointments of another account, when the totals or the list are read, then they are never included, and the `patientId` of a patient of that account, or one that is not valid, answers totals "0.00" and an empty list.
- **AC-20** · Given no valid access token, when either route is called, then the API answers 401 "Entre para continuar."; on the web, `/finances` without a session opens `/sign-in?next=/finances`.
- **AC-21** · Given a network failure or a 5xx answer, when the page or the section loads, then it shows "Algo deu errado. Tente novamente em instantes." with the button "Tentar novamente", and never totals of zero.
- **AC-22** · Given any request or error of these routes, then no log line or error answer carries a patient name or an amount, and the list does not carry the appointment notes.

## Out of scope

- Setting the fee and recording or undoing a payment: SPEC-007.
- Totals by the date of the payment (cash basis), charts and a comparison between months.
- Exporting to a spreadsheet, receipts, invoices and tax reports.
- Sending the payment reminder to the patient.
- The finances of room rentals (Phase 2).

## Risks and questions

Proposed by the agent and kept by the owner at the approval (2026-12-15); none blocks a criterion:

- The month is the one of the session, not of the payment (AC-5), so "Recebido", "Pendente" and "A realizar" add up to what the month's sessions are worth. A report by payment date, useful for tax, would be another story.
- Sessions still to come are separate from "Pendente" (AC-1): with series of up to one year, adding them up would show as owed sessions that have not happened.
- Depends on SPEC-007. `billing` is one of the planned contexts of `AGENTS.md`.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `47-see-what-was-received-and-what-is-owed` (#47). API in `apps/api/test/billing.e2e-spec.ts` (e2e), rules in `packages/shared/src/billing.test.ts` (shared), screens in `apps/web/src/pages/finances/FinancesPage.test.tsx` (web), `PatientFinances.test.tsx` (patient) and `apps/web/src/App.test.tsx` (app).

| Criterion | Test | Status |
| --------- | ---- | ------ |
| AC-1 | e2e · AC-1; web · AC-1 | ✅ |
| AC-2 | shared · AC-2 (2); web · AC-2 (5) | ✅ |
| AC-3 | e2e · AC-3 | ✅ |
| AC-4 | e2e · AC-4 | ✅ |
| AC-5 | e2e · AC-5 (2) | ✅ |
| AC-6 | e2e · AC-6 (2); web · AC-6 | ✅ |
| AC-7 | e2e · AC-7 (2); web · AC-7 (4) | ✅ |
| AC-8 | e2e · AC-8; web · AC-8 | ✅ |
| AC-9 | e2e · AC-9 (4); web · AC-9 (2) | ✅ |
| AC-10 | e2e · AC-10; web · AC-10 | ✅ |
| AC-11 | e2e · AC-11; shared · AC-11; web · AC-11 (2) | ✅ |
| AC-12 | web · AC-12 | ✅ |
| AC-13 | e2e · AC-13; patient · AC-13 | ✅ |
| AC-14 | e2e · AC-14; patient · AC-14 | ✅ |
| AC-15 | patient · AC-15 | ✅ |
| AC-16 | e2e · AC-16; patient · AC-16 | ✅ |
| AC-17 | web · AC-17; `useAppointmentMutations.test.tsx` · SPEC-008 AC-17 | ✅ |
| AC-18 | e2e · AC-18 (9); shared · AC-18 (12); web · AC-18 | ✅ |
| AC-19 | e2e · AC-19 (6) | ✅ |
| AC-20 | e2e · AC-20 (2); app · SPEC-008 AC-20 | ✅ |
| AC-21 | web · AC-21 (3); patient · AC-21 | ✅ |
| AC-22 | e2e · AC-22 (5) | ✅ |

Notes:

- The page of the list is also in the URL (`&page=<n>`), so going back from an appointment returns to the same page; a page that no longer exists gives place to the last one.
- A month or a period of the URL that is not valid opens the current month.
- With a situation chosen and nothing to list, the text is "Nenhum atendimento com esta situação neste período.", since "Nenhum atendimento neste período." would contradict the totals above it.
- "Filtrar por paciente" shows the first 100 patients and finds the others by name in the API, as in the schedule (#40).
