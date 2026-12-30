# SPEC-030 · Set the working hours and block the schedule

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-019 (#199)
- **Issue:** #206
- **Type:** feat
- **Area:** `apps/api` (`appointments` module), `packages/shared` (rules and types), `apps/web` (`/schedule`)
- **Source:** US-019 (#199); prototype approved by the owner on 2026-12-30 (sections "Psicólogo · Agenda" and "Celular · Agenda")
- **Related ADRs:** ADR-022, ADR-023, ADR-025

## Problem

The schedule accepts a session at any time: on a holiday, during her vacation or on a day she does not work. She keeps it in her head, and before a vacation she cancels session by session and warns each patient herself.

## Users

- **Psychologist with an account:** sets the hours once and blocks days a few times a month, on the computer or the phone. Sees only her account (ADR-022).
- **Patient or guardian:** receives the notice of a cancelled session.
- **Platform admin:** never sees any of this (ADR-023).

## Contracts and integrations

Every route requires the access token of who has an account.

| Method | Path | Use |
| ------ | ---- | --- |
| GET, PUT | `/api/schedule-settings` | `workingHours: [{ weekday, start, end }]`, with `weekday` from 1 (Monday) to 7, and the reminders of SPEC-031 |
| GET | `/api/schedule-blocks?from=&to=` | The blocks that touch the days, at most 42 |
| POST | `/api/schedule-blocks/preview` | The sessions inside a block not saved yet |
| POST | `/api/schedule-blocks` | Blocks: `{ reason, from, to, startTime, endTime, weekly, sessions }`, with `sessions` `null` or `{ action: 'keep' \| 'cancel', ids }` |
| DELETE | `/api/schedule-blocks/:id` | Unblocks |
| POST, PUT | `/api/appointments`, `/api/appointments/:id` | Now refuse a blocked time with 409 `{ message, blocked: ['YYYY-MM-DD'] }`; a series may go without those days with `skipBlocked: true` |

A block goes from a day to another, both included, in Brasília time: whole days, or the same hours on each of them (`startTime` and `endTime`). With `weekly` it has at most 7 days and repeats every week from then on, until it is removed. A session is inside a block when any part of it is.

## Acceptance criteria

**Working hours**

- **AC-1** · Given "Horários e lembretes" in the schedule, when she opens it (`/schedule/settings`), then "Horários de atendimento" shows the seven days, each with a check, its start and its end, or "Não atende"; "Fora deles a agenda avisa, mas deixa marcar."; "Salvar" shows "Horários e lembretes salvos.".
- **AC-2** · Given a day checked whose end is not after its start, or without one of them, when she saves, then that day says "Informe um fim depois do início." and nothing is saved.
- **AC-3** · Given Thursday from 08:00 to 12:00, when she schedules or reschedules to a Thursday at 11:30 with 50 minutes, or to a day without hours, then the form says "Fora do seu horário de atendimento." with the hours of that day, and saving works without another question.
- **AC-4** · Given a series with sessions outside of the hours, then the form says how many of them are ("2 atendimentos ficam fora do seu horário de atendimento.").
- **AC-5** · Given no day checked, as in an account that never set them, then nothing is said when scheduling.

**Blocking**

- **AC-6** · Given "Bloquear horário" in the schedule, when she chooses it, then a drawer over the schedule (`/schedule/block`) asks "Motivo" (Férias, Feriado, Curso ou evento, Compromisso pessoal or Outro, with "Só você vê o motivo."), "De", "Até", "Dia inteiro", checked, and "Repetir toda semana"; without "Dia inteiro" it asks the start and the end of the hours too, and with "Repetir toda semana" it says "Repete toda semana, sem data para acabar. Para parar, desbloqueie na agenda.".
- **AC-7** · Given sessions still to come inside the block, when she fills it in, then the drawer lists them ("2 atendimentos no período", each with the patient, the day and the time), and "Continuar" asks "O que fazer com os 2 atendimentos?", with "Cancelar e avisar", "Manter os 2" and "Voltar", and says "Os atendimentos cancelados não podem ser reativados, nem ao desbloquear. Quem tem e-mail recebe o aviso.", with how many already have a receipt issued (SPEC-029, AC-23). Without any, "Bloquear" blocks at once.
- **AC-8** · Given "Cancelar e avisar", when it is chosen, then the block is saved and those sessions are cancelled, as in SPEC-006, in one step, and the schedule says "Férias bloqueadas. 2 atendimentos cancelados." ("Horário bloqueado." for the other reasons).
- **AC-9** · Given "Manter os 2", when it is chosen, then the block is saved, the sessions stay scheduled, and the schedule says "Férias bloqueadas. 2 atendimentos mantidos.".
- **AC-10** · Given a session scheduled in the period after the drawer listed them, when she decides, then nothing is saved, the API answers 409 "Os atendimentos do período mudaram. Confira antes de continuar." and the drawer shows the current ones.
- **AC-11** · Given "Até" before "De", a period over 366 days, one that is over, an end of the hours not after the start, or a weekly block over 7 days, when it is sent, then the API answers 400 with the message of the field and nothing is saved.
- **AC-12** · Given a cancelled session of a patient with an e-mail, when it is cancelled by a block, then they receive one e-mail with every session cancelled in it (for a minor, the first guardian with an e-mail); who has no e-mail receives nothing, two people with the same address receive one each, and a failure to send does not undo the block. The notices go out one after another, and one that the provider refuses for too many requests or for a failure of its own is tried 3 times in all. The e-mail has the name of the professional, the days and the times, and never the reason, psychology, or the name of a minor.

**What a block does**

- **AC-13** · Given a block, when the week or the day is opened, then each blocked day shows its reason and period ("De 31/12/2026 a 08/01/2027") or its hours, on a phone too, and whatever the patient chosen in the filter.
- **AC-14** · Given a block, when a session is scheduled or moved into it, even in part, then the API answers 409 "A agenda está bloqueada em 31/12/2026." and nothing is saved, with or without `allowOverlap`; one that ends as the block starts is accepted.
- **AC-15** · Given a series with some sessions on blocked days, when it is scheduled, then the form lists the days and offers "Agendar sem estas datas", which schedules the other ones.
- **AC-16** · Given a session kept inside a block, when its notes, fee or payment change, without another day, time or duration, then the change is accepted.
- **AC-17** · Given a weekly block on Tuesdays from 12:00 to 13:00, when any later week is opened, then its Tuesday shows it, and no session is scheduled there; the week before its start does not have it.
- **AC-18** · Given a block in the schedule, when she chooses it, then "Desbloquear" takes it away, with "Horário desbloqueado.", and the time accepts sessions again; the ones that were cancelled stay cancelled, and a weekly one leaves every week.

**Access and secrecy**

- **AC-19** · Given blocks and hours of another account, when the routes are called, then they are never shown, never prevent a session, and unblocking one answers 404 "Bloqueio não encontrado.".
- **AC-20** · Given no valid access token, then every route answers 401; given the platform admin, 403.
- **AC-21** · Given any request or error of these routes, then no line of the log carries a name, an e-mail or a reason.
- **AC-22** · Given a failure to load the blocks or the settings, then the page says so with "Tentar novamente", and never shows a blocked day as free nor empty hours.

## Out of scope

- The reminders and the answer of the patient: SPEC-031, on the same page.
- The time grid of the prototype: the present schedule shows the block at the top of each day.
- Changing a block: she removes it and makes another.
- Two intervals in one day: a weekly block covers the lunch.
- National holidays filled in by the system.

## Risks and questions

Implemented while in review, by the owner's order of 2026-12-30. Decided by the agent where the prototype does not answer; none blocks a criterion:

- **Who gets the notice of a cancelled session:** the approved screen says "Quem tem e-mail recebe o aviso do cancelamento", so it does not depend on having accepted the reminders. If the owner wants only who accepted, AC-12 changes.
- The reasons other than "Férias" were chosen by the agent. None is about health, on purpose.
- With hours, a block of several days takes the same hours on each of them.
- The prototype has no way to unblock (AC-18), nor to schedule a series over a vacation (AC-15): without them a block would be a trap.
- The working hours and the blocks belong to the account, as the schedule does. An account with more than one psychologist, which cannot be made yet, will need them by person.
- The notices wait in the memory of the API: if it is killed while it sends them, the ones left are lost, and nothing on the screen says who was not told. One without an answer of the provider is not tried again, since it may have gone out.
- Two requests at the same instant, one that blocks and one that schedules, may both pass, as in the clash of SPEC-005 (AC-8): the session then appears inside the block.
- When the working hours do not load, the forms that schedule say nothing about them: they only warn, and saving does not depend on them. The schedule itself shows no day while the blocks do not load.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `205-receipts-hours-and-reminders`. Tests: `apps/api/test/schedule-blocks.e2e-spec.ts` (e2e), `apps/api/src/mail/mail-queue.service.spec.ts` (queue), `packages/shared/src/schedule-blocks.test.ts` (shared), `packages/shared/src/schedule-settings.test.ts` (settings), `apps/web/src/pages/schedule/ScheduleBlocks.test.tsx` (web), `apps/web/src/pages/schedule/ScheduleSettingsPage.test.tsx` (page).

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | e2e · AC-1; settings · AC-1; page · AC-1 | ✅ |
| AC-2 | e2e · AC-2; settings · AC-2; page · AC-2 | ✅ |
| AC-3 | e2e · AC-3; settings · AC-3; page · AC-3 | ✅ |
| AC-4 | page · AC-4 | ✅ |
| AC-5 | settings · AC-5; page · AC-5 | ✅ |
| AC-6 | web · AC-6 | ✅ |
| AC-7 | e2e · AC-7; shared · AC-7; web · AC-7 | ✅ |
| AC-8 | e2e · AC-8; shared · AC-8; web · AC-8 | ✅ |
| AC-9 | e2e · AC-9; shared · AC-9; web · AC-9 | ✅ |
| AC-10 | e2e · AC-10; web · AC-10 | ✅ |
| AC-11 | e2e · AC-11; shared · AC-11; web · AC-11 | ✅ |
| AC-12 | e2e · AC-12; queue · AC-12 | ✅ |
| AC-13 | e2e · AC-13; shared · AC-13; web · AC-13 | ✅ |
| AC-14 | e2e · AC-14; shared · AC-14; web · AC-14 | ✅ |
| AC-15 | e2e · AC-15; web · AC-15 | ✅ |
| AC-16 | e2e · AC-16 | ✅ |
| AC-17 | e2e · AC-17; shared · AC-17; web · AC-17 | ✅ |
| AC-18 | e2e · AC-18; web · AC-18 | ✅ |
| AC-19 | e2e · AC-19 | ✅ |
| AC-20 | e2e · AC-20 | ✅ |
| AC-21 | e2e · AC-21 | ✅ |
| AC-22 | web · AC-22; page · AC-22 | ✅ |
