# SPEC-021 · See what needs attention on the start page

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-016 (#184)
- **Issue:** #188
- **Type:** feat
- **Area:** `apps/api` (new `home` module), `packages/shared` (`home`), `apps/web` (`/home`, menus)
- **Source:** US-016 (#184); prototype in Figma, approved by the owner on 2026-12-30 (section "Psicólogo · Início" and its phone version); code of `apps/api` and `apps/web` (checked on 2026-12-30)
- **Related ADRs:** ADR-022, ADR-023
- **Changes earlier specs:** the page that opens after signing in and at `/` becomes `/home` instead of `/schedule`, for the psychologist (SPEC-005, SPEC-014 AC-11, SPEC-020 AC-13); "Início" comes first in the menus (SPEC-020, AC-6 and AC-10)

## Problem

Who signs in lands on the week of the schedule and has to go through three areas to know what is next: the schedule for the next session, the page of each patient for the notes not written, and the finances, month by month, for what was not paid. A session without a note or a payment forgotten in an earlier month shows nowhere by itself.

## Users

- **Psychologist with an account:** opens it at the start of the day and between sessions, on the computer or the phone. Sees only the data of her account and, of the record, only the one that is hers (ADR-022).
- **Platform admin:** does not have this page (ADR-023).

## Contracts and integrations

This route is created by this spec; it requires the access token of who has an account, and the user and the account are always the ones of the token. "Today" and "this month" are in Brasília time, and a session is done or upcoming by its start, as in SPEC-008.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/home` | Everything the page shows, in one answer |

| Part of the answer | What it has |
| ------------------ | ----------- |
| `next` | The first scheduled session of today that has not started: `appointmentId`, `patientId`, `patientName`, `start`, `age` and, for a patient under 18, the `guardian` (name and relationship); null when there is none |
| `today` | The scheduled sessions of today, in order: `id`, `patientName`, `start` |
| `month` | `appointments`, `done` and `upcoming` (scheduled sessions of the month), `received` (the sum of the paid ones, by the date of the session, as in SPEC-008) and `paid` (how many) |
| `due` | What has started and was not paid, of any date: `amount`, `appointments`, `patients` (how many) and `first`, the 5 patients who owe the most, with `patientId`, `patientName` and `amount` |
| `patients` | `active` and `incompleteAnamneses`, the active ones whose anamnesis she started and has not finished |
| `notes` | Sessions of the last 30 days, already started, without a progress note: `total` and `first`, the 5 most recent, with `appointmentId`, `patientId`, `patientName` and `start`. A patient whose anamnesis is of another psychologist does not enter |

Web route: `/home`, "Início".

## Acceptance criteria

Interface texts in pt-BR, as they must appear. In the examples it is Wednesday, 30/12/2026, 11:00 in Brasília.

**The page**

- **AC-1** · Given a psychologist who signs in, or opens `/`, then `/home` opens, titled "Bom dia, Helena" with her first name ("Bom dia" from 5:00, "Boa tarde" from 12:00, "Boa noite" from 18:00), with "Quarta, 30 de dezembro" and the button "Novo atendimento", which opens `/schedule/new`.
- **AC-2** · Given a session today at 14:00 with Lívia Barreto, 10 years old, when the page opens, then the highlight says "Seu próximo atendimento, às 14:00", "Lívia Barreto", "10 anos. Responsável: Paula Lima, mãe" and "Abrir ficha", which opens her page; for an adult it says only the age.
- **AC-3** · Given no other session today, then the highlight says "Nenhum outro atendimento hoje." with "Ver agenda", which opens `/schedule`.
- **AC-4** · Given 31 sessions done and 4 upcoming in December, then "Atendimentos em dezembro" shows "35" and "31 realizados, 4 a realizar"; cancelled sessions do not count.
- **AC-5** · Given 27 paid sessions in December adding up to 5,040 reais, then "Recebido em dezembro" shows "R$ 5.040,00" and "27 atendimentos pagos".
- **AC-6** · Given 4 sessions of 3 patients already started and not paid, one of them in November, adding up to 720 reais, then "Pendente" shows "R$ 720,00" and "4 atendimentos, 3 pacientes"; a session without a fee, with the fee zero, cancelled or still to come does not count.
- **AC-7** · Given 24 active patients, one of them with an anamnesis she started and did not finish, then "Pacientes ativos" shows "24" and "1 com anamnese incompleta"; with none incomplete, "Nenhuma anamnese incompleta".
- **AC-8** · Given four sessions today, then "Hoje" says "4 atendimentos" and lists the name and the time of each in order, and each opens the page of that session.
- **AC-9** · Given a session of today and one of yesterday without a note, then "Evoluções a escrever" says "2 sessões sem evolução" and lists the most recent first, with "Hoje", "Ontem" or the date (`dd/mm`), and each opens the form of a new note with that session chosen.
- **AC-10** · Given patients who owe, then "A receber" says "R$ 720,00 pendentes" and lists the 5 who owe the most with their amounts, and each opens the page of the patient.
- **AC-11** · Given more than 5 in "Evoluções a escrever" or in "A receber", then the list ends with "e mais 3", with how many were left out.

**Nothing to do, failure and access**

- **AC-12** · Given nothing in a list, then it says "Nenhum atendimento hoje.", "Nenhuma evolução a escrever." or "Nenhum pagamento pendente." in its place.
- **AC-13** · Given a network failure or a 5xx answer, when the page loads, then it says "Algo deu errado. Tente novamente em instantes." with "Tentar novamente", and shows no zero nor empty list.
- **AC-14** · Given a session scheduled, paid or cancelled, a note written or an anamnesis finished in the app, when she comes back to the page, then it shows the new situation without reloading.
- **AC-15** · Given two accounts, when one reads `/api/home`, then nothing of the other is in the answer.
- **AC-16** · Given no valid access token, then the API answers 401 "Entre para continuar."; given the one of a platform admin, then 403 "Você não tem acesso a esta área.", and `/home` leads them to `/admin/accounts`.
- **AC-17** · Given the answer of `/api/home`, then it carries no notes of a session, text of a progress note nor answer of an anamnesis, and no log line carries the name of a patient.
- **AC-18** · Given a session today at 23:30 in Brasília, already tomorrow in UTC, then it counts as today and in the month of Brasília.

**Menus**

- **AC-19** · Given the menus of SPEC-020, then "Início" is the first item of both and opens `/home`, and it is marked there.
- **AC-20** · Given 2 notes to write and 3 patients who owe, then on the computer "Início" shows "2" and "Financeiro" shows "3", read by a screen reader as "2 evoluções a escrever" and "3 pacientes com pagamento pendente"; with nothing to do, or while it is not known, there is no number.
- **AC-21** · Given a next session today, when any page other than `/home` is open on the computer, then the side menu shows "Próximo, às 14:00", the name of the patient and "Abrir ficha"; without one, nothing in its place.
- **AC-22** · Given a screen of 360 px and a patient whose name has 200 characters without spaces, when `/home` opens, then nothing goes past the side of the screen, and the bottom menu has "Início", "Agenda", "Pacientes", "Financeiro" and "Mais" in one line.

## Out of scope

- Choosing what the page shows, and charts.
- Marking as paid or writing a note without leaving the page.
- Notices by e-mail or push of what is waiting.
- What comes with other stories: documents, receipts, reminders and rooms.

## Risks and questions

- The owner ordered the development of the six parts of the approved prototype without stops (2026-12-30), so this spec is implemented while it is in review: its approval comes with the pull request that brings it (blocks no AC).
- "Pendente" here is of any date, and in `/finances` it is of the period chosen: the two numbers differ when something is owed from another month. The card says how many sessions and patients it counts (blocks no AC).
- The page loads again when the next session starts, when the window gets the focus back and after a save, never at a fixed interval: that would keep a tab left open signed in past the limit without use (SPEC-002, AC-7) (blocks no AC).
- The number of "Financeiro" in the menu counts who owes from any month, and `/finances` opens in the present one: she may have to change the period to find them (blocks no AC).
- The notes look at the last 30 days, so who starts using the app with old sessions does not get a list that never ends. A session older than that is still found in the page of the patient (blocks no AC).
- A family orientation or a school visit counts as a session without a note, as in SPEC-011, which accepts a note for any type (blocks no AC).
- The side menu shows the name of a patient on every page (AC-21), as in the prototype approved by the owner: someone beside the screen can read it. It is the same name the schedule shows (blocks no AC).

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `188-start-page`. Tests: `apps/api/test/home.e2e-spec.ts` (e2e), `packages/shared/src/home.test.ts` (shared), `apps/web/src/pages/home/HomePage.test.tsx` (web) and `apps/web/src/pages/Dashboard.test.tsx` (menus).

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | shared · AC-1; web · AC-1; menus · AC-1 | ✅ |
| AC-2 | e2e · AC-2; web · AC-2 | ✅ 👁 |
| AC-3 | e2e · AC-3; web · AC-3 | ✅ 👁 |
| AC-4 | e2e · AC-4; shared · AC-4; web · AC-4 | ✅ |
| AC-5 | e2e · AC-5; web · AC-5 | ✅ |
| AC-6 | e2e · AC-6; web · AC-6 | ✅ |
| AC-7 | e2e · AC-7; web · AC-7 | ✅ |
| AC-8 | e2e · AC-8; web · AC-8 | ✅ |
| AC-9 | e2e · AC-9; shared · AC-9; web · AC-9 | ✅ |
| AC-10 | e2e · AC-10; web · AC-10 | ✅ |
| AC-11 | e2e · AC-11; web · AC-11 | ✅ |
| AC-12 | web · AC-12 | ✅ 👁 |
| AC-13 | web · AC-13 | ✅ 👁 |
| AC-14 | web · AC-14 | ✅ |
| AC-15 | e2e · AC-15 | ✅ |
| AC-16 | e2e · AC-16; menus · SPEC-014 AC-12 | ✅ |
| AC-17 | e2e · AC-17 | ✅ |
| AC-18 | e2e · AC-18, AC-4 | ✅ |
| AC-19 | menus · AC-19 | ✅ |
| AC-20 | menus · AC-20 | ✅ |
| AC-21 | menus · AC-21 | ✅ 👁 |
| AC-22 | web · AC-22; menus · SPEC-020 AC-10 | ✅ 👁 |

- **Checked by eye** in Chrome, over the production build, at 360, 768, 1024, 1200 and 1440 px: nothing past the side, no amount in two lines, and the page without a next session, with nothing to do and with a failure.
