# SPEC-023 · See the schedule in a grid and the finances of the period

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-017 (#189)
- **Issue:** #197
- **Type:** feat
- **Area:** `apps/web` (`/schedule`, `/finances`, `/account`), `apps/api` (`appointments`, `billing`), `packages/shared` (`appointments`, `billing`)
- **Source:** US-017 (#189); prototype in Figma, approved by the owner on 2026-12-30 (sections of the schedule, of the finances and of my account, and their phone versions; "Drawer e dialog" of the design system); code of `apps/api` and `apps/web` (checked on 2026-12-30)
- **Related ADRs:** ADR-022, ADR-023, ADR-028
- **Changes earlier specs:** listed in "What this replaces"

## Problem

The schedule lists the sessions of each day as lines of text: it does not show how long each one is, where the free time is nor which ones still need a note, and scheduling, rescheduling, charging and receiving take the place of what she was looking at. In the finances the period is between two buttons, the oldest session comes first and the totals do not say how many sessions they add up.

## Users

- **Psychologist with an account:** looks at the schedule many times a day, often on the phone and between two sessions, and at the finances a few times a month. Sees only her own account (ADR-022).
- **Platform admin:** has none of these pages (ADR-023).

## Contracts and integrations

It uses the drawer, the dialogs, the pages of a list and the `counts` of SPEC-022, which comes first. No route is created; the access rules stay:

| Method | Path | Change |
| ------ | ---- | ------ |
| GET | `/api/appointments` | Each appointment also has `needsNote`: true when it is scheduled, has no progress note, and the anamnesis of its patient is not of another psychologist. The screen decides by the clock whether it already started |
| GET | `/api/billing/appointments` | Accepts `order`: `oldest` (as today, and when absent) or `newest` |

Web routes: `/schedule` as today, with `view=day` or `view=week`, `date` and `patientId`; `/schedule/new` accepts, besides `date`, `time=<HH:MM>` and `patientId`, and what is not valid is left out.

**State of a session in the grid**, calculated by the screen, in Brasília time:

| State | When | In the day | In the week |
| ----- | ---- | ---------- | ----------- |
| Note missing | Started and `needsNote` | "Falta a evolução" | "08:00, sem evolução" |
| Done | Started, without a note missing | "Concluído" | "09:00" |
| Next | The first session of today, among the ones shown, that has not started | "Próximo" | "14:00" |
| Scheduled | Has not started and is not the next | "Agendado" | "16:00" |
| Cancelled | Cancelled | "Cancelado", with the name struck through | "16:00, cancelado", with the name struck through |

"Computer" and "phone" are the ones of SPEC-020: from 1024 px wide, and below it.

**What this replaces**

| Before | Now |
| ------ | --- |
| SPEC-005, AC-1 and AC-3: after scheduling, the day of the session opens | AC-13 |
| SPEC-005, AC-7 to AC-10, and SPEC-006, AC-4: the clash warning inside the form | AC-14, a dialog; the rule, the list and the buttons stay |
| SPEC-005, AC-12 and AC-13: a list by day, with the type, and "Anterior", "Próxima" | AC-1 to AC-9 |
| SPEC-005, AC-15: "Agendar atendimento" in the empty week | AC-10 |
| SPEC-006, AC-1 to AC-3: rescheduling inside the page of the session | AC-15 and AC-16; what changes and the messages stay |
| SPEC-007, AC-4 and AC-8 to AC-10: the fee and the payment inside the page | AC-19 to AC-21; the rules and the messages stay |
| SPEC-007, AC-15: "Pago" and "Pendente" in the schedule | The state of the table above; the payment is in the page of the session and in the finances |
| SPEC-008, AC-1, AC-2, AC-8 and AC-10: the title, the order and the fields of the period | AC-22 to AC-26 |

## Acceptance criteria

Interface texts in pt-BR, as they must appear. In the examples it is Wednesday, 30/12/2026, 10:20 in Brasília.

**Grid**

- **AC-1** · Given the computer, when `/schedule` opens, then the title is "28 de dezembro a 3 de janeiro" ("7 a 13 de dezembro" inside one month; with the year when the first day is not of the current one), and the grid has the seven days as columns, "Seg 28" to "Dom 3", today as "Hoje, 30" and highlighted, and the hours as lines.
- **AC-2** · Given a session from 14:00 to 14:50, when the grid shows it, then its block starts at the line of 14:00 and is as tall as its 50 minutes, with the name shown of the patient and the text of its state.
- **AC-3** · Given sessions between 08:00 and 18:00, or none, then the grid goes from 08:00 to 18:00; given one at 06:30 and one that ends at 21:20, then it goes from 06:00 to 22:00; one that goes past midnight is drawn on the day it starts, until 24:00.
- **AC-4** · Given two sessions at the same time, or so close that their blocks would cover each other, then they are side by side, and a block is never lower than 24 px nor hides the name completely.
- **AC-5** · Given the "Dia" view on the computer, then the title is "Quarta, 30 de dezembro", and each session takes the width of the grid, with the time, the name and the state.
- **AC-6** · Given today in the grid, then a line marks 10:20, with the time beside it in the day view, and moves as the minutes pass, as do the states; it is not shown on another day nor when the time is out of the grid.
- **AC-7** · Given the day view of today or of a day to come on the computer, without a filter, with a session until 09:50 and the next one at 14:00, then the space says "Livre das 11:00 às 14:00." with "Agendar aqui", which opens the form with that day and 11:00 filled in; it counts only whole hours from now on, between two sessions, and is shown from two hours up.
- **AC-8** · Given the phone, whatever `view` the address has, then one day is shown: the title is "Dezembro" (with the year when it is not the current one), above it a button for each day of the week, from Monday to Sunday, the one shown marked with `aria-current="date"`, and below it the sessions, with the name and the state.
- **AC-9** · Given the arrows, named "Semana anterior" and "Próxima semana" in the week and on the phone, and "Dia anterior" and "Próximo dia" in the day, then they move the date in the address, on the phone keeping the day of the week; "Hoje" goes to today, and "Semana" and "Dia" keep the date.
- **AC-10** · Given a week or a day without sessions, then the grid is shown with "Nenhum atendimento nesta semana." or "Nenhum atendimento neste dia." above it, and "Novo atendimento" opens the form with the date shown (today, when the week shown has it, or its Monday).
- **AC-11** · Given a keyboard or a screen reader, then each day is a region named "quarta-feira, 30/12" with the list of its sessions by the time; each one is a link named "09:00 às 09:50, Marina Duarte, Atendimento, Concluído", reached with Tab in that order, with a visible focus, and opens `/schedule/<id>`; the lines and the hours are not read.

**Schedule and reschedule**

- **AC-12** · Given "Novo atendimento", "Agendar aqui" or "Agendar" of a patient, then the drawer "Agendar atendimento" opens, as in SPEC-022 (AC-1 to AC-8), with the fields of SPEC-005 and SPEC-007 and what the address brings already filled in, which does not count as typed; closed without saving, it goes back to where she was, or to `/schedule` when its address was opened directly.
- **AC-13** · Given that drawer, when it is saved, then `/schedule` opens at the date of the first session, in the view she was using or, coming from another page, in the week, with "Atendimento agendado." or "10 atendimentos agendados.".
- **AC-14** · Given a time that clashes, when a scheduling or a rescheduling is sent, then a dialog over the drawer, titled "Horário ocupado", has the list of SPEC-005 (AC-7), "Agendar mesmo assim" or "Salvar mesmo assim", and "Escolher outro horário", which closes only the dialog and gives the focus back to the drawer, with what was typed.
- **AC-15** · Given "Remarcar" in the page of a session, then the drawer "Remarcar atendimento" opens over it, with "Marina Duarte. Hoje está em 30/12/2026, às 09:00.", the fields of SPEC-006 filled in, "Salvar" and "Cancelar"; saved, it closes and the page shows the new data with the message of SPEC-006.
- **AC-16** · Given a session of a series, when "Salvar" is chosen, then the dialog "Remarcar atendimento", with "Este atendimento faz parte de uma série.", asks "Somente este", "Este e os seguintes" or "Voltar", which sends nothing.
- **AC-17** · Given a session changed or cancelled elsewhere while the drawer was open, then the refusal shows, inside the drawer, the current data and what was typed, as today (#44); when it was cancelled, the drawer closes and the page shows "Este atendimento foi cancelado e não pode ser alterado.".

**Page of the session**

- **AC-18** · Given `/schedule/<id>`, then it has the link "Agenda", which goes back to the week or the day as it was left, the name of the patient as the title, "Quarta, 30 de dezembro, das 09:00 às 09:50", "Remarcar" and "Cancelar atendimento" (neither when it is cancelled), "Tipo", "Duração", "Situação" and "Observações", "Abrir ficha", which opens the patient, and, once it started, "Evolução escrita" with "Ver evoluções" or "Falta a evolução" with "Escrever evolução", by the rule of SPEC-011 (AC-4 and AC-5).
- **AC-19** · Given that page, then the payment is a card with "Pagamento pendente", "R$ 180,00", "Marcar como pago" and "Alterar valor"; or "Pago em 30/12/2026", the amount and "Desfazer pagamento"; or "Valor não informado" or "Sem cobrança", with "Alterar valor"; or, cancelled, "Cancelado" and the amount, without a button.
- **AC-20** · Given "Marcar como pago" or "Alterar valor", then a dialog opens with that title, "Marina Duarte, 30/12/2026 às 09:00." (and the amount, in the first), its field, "Salvar pagamento" or "Salvar valor", and "Voltar"; a refusal keeps it open with the message under the field, and in a series "Salvar valor" asks, in the same dialog, "Somente este" or "Este e os seguintes".
- **AC-21** · Given "Desfazer pagamento" or "Cancelar atendimento", then a dialog confirms with the text of today: "Desfazer pagamento?", with "Desfazer pagamento" and "Voltar"; and "Cancelar atendimento", with "Cancelar somente este" in red, "Cancelar este e os seguintes" only in a series, and "Voltar".

**Finances**

- **AC-22** · Given `/finances`, then the title is "Dezembro de 2026" on the computer and "Dezembro" on the phone (with the year when it is not the current one), with the arrows "Mês anterior" and "Próximo mês", which change the month and the address, and "Período personalizado"; a screen reader is told the new period.
- **AC-23** · Given "Período personalizado", then a dialog has "Mostra os atendimentos entre as duas datas.", "De" and "Até" with the period shown, "Aplicar" and "Voltar"; applied, the title becomes "01/12/2026 a 15/12/2026" and the arrows go to the month before or after the first day; a period against SPEC-008 (AC-18) keeps the dialog open with the message.
- **AC-24** · Given the month of SPEC-008 (AC-1), then the cards have "Recebido", "R$ 330,50" and "2 atendimentos"; "Pendente", "R$ 200,00" and "1 atendimento"; "A realizar", "R$ 200,00" and "1 atendimento"; on the phone "Pendente" comes first, in the whole width, and an amount is never broken in two lines nor loses its cents.
- **AC-25** · Given the list, then its title is "35 atendimentos no período", with "Situação" beside it, and the most recent session comes first; each row has "31/12/2026 10:00", the patient, the situation and the amount and opens the session; on the phone it has the name, "31/12 às 10:00", the situation and the amount.
- **AC-26** · Given an `order` other than `oldest` or `newest`, when it is sent to `/api/billing/appointments`, then the API answers 400 with `fields.order` "Escolha uma ordem válida."; given two sessions at the same time, then no page repeats nor skips one, in either order.

**My account**

- **AC-27** · Given `/account` on the computer, then "Seus dados", "Senha" and "Termos aceitos" are sections one below the other, each with its title and its explanation at the left and its fields at the right; on the phone the title comes above the fields; under "Seus dados" is "Para corrigir o CRP ou o e-mail, abra um chamado no Suporte.", under "Senha" is "Ao trocar a senha, você continua neste navegador e sai dos outros.", and the button is "Trocar senha"; everything else is as in SPEC-018.

**Failures, access and edges**

- **AC-28** · Given a schedule being loaded, then "Carregando..." is shown and no "Nenhum atendimento"; given a failure, then "Algo deu errado. Tente novamente em instantes." with "Tentar novamente" takes the place of the grid, and the title, the arrows and the filter stay; a failure to load again keeps the grid that was there.
- **AC-29** · Given a patient whose anamnesis is of another member of the account, when either reads `/api/appointments`, then who did not write it gets `needsNote: false`, whether there is a note or not; the answer has no text, date nor id of a note, and nothing of another account.
- **AC-30** · Given a browser in Lisbon and a session at 23:30 of 30/12 in Brasília, then it is on 30/12 at 23:30 in the grid, and today, the line of now and the free time follow Brasília.
- **AC-31** · Given a screen of 360 px and a patient whose name has 200 characters without spaces, when the schedule, the session, the finances, the account or any of their windows opens, then nothing goes past the side of the screen and the name is cut with an ellipsis in the grid and in the lists.
- **AC-32** · Given any request or error of the routes above, then no log line carries the name of a patient, the notes of a session or an amount.

## Out of scope

- "Bloquear horário", "Horários e lembretes", the answers of the patients and the working hours, which will also say where the grid and the free time start and end; and "Recibos" and "Dados fiscais": the part of the receipts, working hours and reminders. Until then the finances have no tabs.
- "Paciente faltou": the part of the care cycle.
- "Como você usa o Favo" in `/account`: the part of the rooms and account profiles.
- Dragging a session to another time, choosing an empty hour of the grid, and a view of the month.
- The patients, their pages and the patterns of the windows and lists: SPEC-022. The support: SPEC-024.

## Risks and questions

- The owner ordered the development of the six parts of the approved prototype without stops (2026-12-30), so this spec is implemented while it is in review: its approval comes with the pull request that brings it (blocks no AC).
- Decided by the agent where the prototype is silent or differs from a rule that exists; none blocks AC-1:
  - **Every session of the grid opens its own page (AC-11)**, where the note and the patient are one step away. In the prototype it goes sometimes to the note and sometimes to the patient, and on the phone always to the session.
  - **A session counts as started by its start (states)**, as in SPEC-021: during the session it already says "Falta a evolução". Unlike the start page, which looks at the last 30 days, the grid says it for any date, because it shows only what she went to see.
  - **The type** is no longer written on the block, as in the prototype; it is read by a screen reader and is in the page of the session.
  - **The end of a series by a date (SPEC-005, AC-5)** stays in the form, though the prototype draws only the number of sessions; so does the filter by patient of the finances, above the cards.
  - **The amounts of the phone (AC-24)** keep their cents, against the drawing, so that "R$ 5.040" and "R$ 5.040,50" are never read as the same kind of number.
  - **The version of the terms** stays in the sentence of SPEC-018 (AC-3), though the prototype leaves it out.
  - **The week is not offered on the phone (AC-8)**: seven columns do not fit in 360 px.
- "Pagamento pendente" is also what a session still to come says in its page, as today (SPEC-007), while the finances call it "A realizar" (blocks no AC).
- The browser's back button closes a drawer without asking, as in SPEC-022.
- AC-1 to AC-8, AC-24 and AC-31 have an automated part (the calculation of the positions, the content) and a check by eye at 360, 768 and 1440 px, since jsdom has no layout.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `197-schedule-grid-and-finances`. Tests: `apps/api/test/appointments.e2e-spec.ts` (appointments), `apps/api/test/billing.e2e-spec.ts` (billing) and, in `apps/web/src/pages/`, `schedule/grid.test.ts` (grid), `schedule/SchedulePage.test.tsx` (page), `schedule/ScheduleBlocks.test.tsx` (blocks), `schedule/NewAppointment.test.tsx` (form), `schedule/AppointmentChanges.test.tsx` (changes), `schedule/AppointmentPayment.test.tsx` (payment), `schedule/AppointmentPage.test.tsx` (session), `finances/FinancesPage.test.tsx` (finances) and `account/AccountPage.test.tsx` (account). "By eye": looked at in the browser, over the production build, with made-up data.

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | page · AC-1; grid · AC-1 | ✅ |
| AC-2 | grid · AC-2; page · AC-2; by eye | ✅ |
| AC-3 | grid · AC-3 | ✅ |
| AC-4 | grid · AC-4; by eye | ✅ |
| AC-5 | grid · AC-1, AC-5 and AC-8; page · AC-9 (the title of a day) | ✅ |
| AC-6 | page · AC-6; by eye | ✅ |
| AC-7 | grid · AC-7; page · AC-7 | ✅ |
| AC-8 | page · AC-8; by eye | ✅ |
| AC-9 | page · SPEC-005 AC-12 and AC-13, AC-9 | ✅ |
| AC-10 | page · AC-10, SPEC-005 AC-15 | ✅ |
| AC-11 | page · SPEC-005 AC-12 (regions, order and names) | ✅ |
| AC-12 | form · AC-12, SPEC-005 AC-15 | ✅ |
| AC-13 | form · SPEC-005 AC-1 and AC-3, AC-13 | ✅ |
| AC-14 | form · SPEC-005 AC-7 to AC-10, AC-14; changes · AC-14; blocks · SPEC-030 AC-15 | ✅ |
| AC-15 | changes · AC-15, SPEC-006 AC-1 | ✅ |
| AC-16 | changes · AC-16, SPEC-006 AC-1 and AC-2 | ✅ |
| AC-17 | changes · #44, SPEC-006 AC-7 | ✅ |
| AC-18 | session · AC-18, SPEC-005 AC-20, SPEC-011 AC-4 and AC-5 | ✅ |
| AC-19 | payment · SPEC-007 AC-1, AC-3, AC-7, AC-12 to AC-14 | ✅ |
| AC-20 | payment · AC-20, SPEC-007 AC-4 to AC-9 | ✅ |
| AC-21 | payment · SPEC-007 AC-10; changes · AC-21, SPEC-006 AC-5 | ✅ |
| AC-22 | finances · AC-22, SPEC-008 AC-2 | ✅ |
| AC-23 | finances · AC-23, SPEC-008 AC-10 and AC-18 | ✅ |
| AC-24 | finances · AC-24; by eye | ✅ |
| AC-25 | finances · AC-25, SPEC-008 AC-8, #85, #147 | ✅ |
| AC-26 | billing · AC-26 | ✅ |
| AC-27 | account · AC-27, SPEC-018; by eye | ✅ |
| AC-28 | page · AC-28, #64; blocks · SPEC-030 AC-22 | ✅ |
| AC-29 | appointments · AC-29 | ✅ |
| AC-30 | page · SPEC-005 AC-16; finances · SPEC-008 AC-6; grid · AC-2 | ✅ |
| AC-31 | By hand, in the browser at 1440, 768, 390 and 360 px, 19 screens with a name of 199 characters without spaces | ✅ |
| AC-32 | appointments · SPEC-005 AC-24; billing · SPEC-008 AC-22 | ✅ |

Decided while implementing:

- A session the patient missed (SPEC-025) says "Faltou" in the grid, in the colors of "Concluído".
- The blocks of SPEC-030 are in the grid too: the ones with hours as a dashed block at their time, the ones of whole days in a row above the hours. A day with a block of a whole day offers no free time.
- A cancelled session still counts as taken in the free time, because its block is still drawn there.
- "Remarcar" opens in a drawer without an address: it needs the session behind it, and the back button leaves the page of the session.
- In the finances, "Período personalizado" says "pagamentos" in the tab "Recibos", and each title counts what is in its list.
- For a member of the account who did not start the record, the page of the session has no card of the note, as the grid does not ask for one.
- The answer of the patient to the reminder (SPEC-031) comes after the state, while the session is to come.
- On the phone the filter by patient is under the days of the week, and "Bloquear horário" and "Horários" after the grid.
- After scheduling with the filter of another patient on, the filter goes away: the new session would not be on the screen (AC-13).
- The series refused for having sessions on blocked days (SPEC-030, AC-15) is asked in the same kind of dialog, titled "Agenda bloqueada".
- "Paciente faltou" stays beside "Remarcar" and "Cancelar atendimento" once the session started, and "Escrever evolução" is only in its card (AC-18), so the page has it once.
- The title of the list counts what is in the list: with a situation chosen, only the ones in it. It includes the cancelled ones, which no total adds up (AC-25).
- The totals of the receipts (SPEC-029) follow the same look, and the month and the custom period are above the tabs, for both.
- The focus goes back to what opened a window or, when what was done took that button away, to the title of the page; a refusal that closes the window keeps it.
