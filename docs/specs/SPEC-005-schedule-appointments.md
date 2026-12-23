# SPEC-005 · Schedule appointments and see the schedule

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-14
- **Date:** 2026-12-14
- **User story:** US-003 (#13)
- **Issue:** #38
- **Type:** feat
- **Area:** `apps/api` (new `appointments` module), `packages/shared` (appointment schemas and the series rule), `apps/web` (schedule and appointment form)
- **Source:** US-003 (#13); conversation with the owner on 2026-12-14 (only appointments with a registered patient, calendar months, series up to one year and 104 sessions)
- **Related ADRs:** ADR-022, ADR-023

## Problem

The psychologist books most of her patients every week at the same time, and keeps that schedule in her head, on paper or in a calendar that knows nothing about her patients. In the prototype `psycho` an appointment named the patient as free text, did not warn when two sessions fell at the same time and a cancelled appointment only changed its payment status. She needs a schedule of her registered patients (SPEC-004) that creates a recurring series at once, warns about clashes and keeps cancelled sessions in the history.

## Users

- **Psychologist with an account:** schedules and reschedules several times a day, on a computer and on a phone between sessions. Sees only the appointments of her own account (ADR-022).
- **Platform admin:** never sees appointments, which name patients and carry notes (ADR-023). The role does not exist yet (US-008), so the rule is proven through another account.

## Contracts and integrations

The routes below are created by this spec in `apps/api`. They require the access token (SPEC-002), and the account is always the one of the token, never one sent by the client. The schemas, the messages and the rule that lists the dates of a series go to `packages/shared`, so the screen and the API count the same sessions.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/appointments?from=<YYYY-MM-DD>&to=<YYYY-MM-DD>&patientId=<id>` | Appointments of the account that start between `from` and `to` (both included, days in Brasília time), at most 42 days, sorted by the start; `patientId` is optional |
| POST | `/api/appointments` | Schedules one appointment or a series (`repeat` present) |
| GET | `/api/appointments/:id` | One appointment, with its patient and its series |
| GET | `/api/patients?status=active&search=<text>` | SPEC-004: the patients to choose from |

Web routes, all behind the sign-in: `/schedule` (the sidebar's "Agenda" leads here, with `?view=day|week&date=<YYYY-MM-DD>&patientId=<id>`), `/schedule/new` and `/schedule/:id` (the appointment; its actions come with SPEC-006).

**Fields of the appointment**

| Field (screen) | Rule | Message when it fails |
| -------------- | ---- | --------------------- |
| Paciente | Required, an active patient of the account | "Escolha um paciente ativo." |
| Data | Required, a real date (past dates are accepted, to record a session that already happened) | "Informe uma data válida." |
| Horário | Required, `HH:MM` from 00:00 to 23:59, in Brasília time | "Informe um horário válido." |
| Duração (minutos) | Whole number from 10 to 480; 50 when not changed | "Informe uma duração de 10 a 480 minutos." |
| Tipo | One of: Atendimento, Avaliação neuropsicológica, Orientação parental, Visita escolar; "Atendimento" when not changed | "Escolha o tipo do atendimento." |
| Observações | Optional, up to 2,000 characters | "Use até 2.000 caracteres nas observações." |

**Fields of the series** (the "Repetir" option of the form)

| Field (screen) | Rule | Message when it fails |
| -------------- | ---- | --------------------- |
| Repetir a cada | Diariamente, Semanalmente, A cada 2 semanas, Mensalmente | "Escolha a frequência." |
| Termina | "Após N sessões" (N from 2 to 104, the first included) or "Em" a date after the first session and at most one year after it | "Informe de 2 a 104 sessões." / "Informe uma data final até um ano depois da primeira sessão." |

The dates of a series: daily adds 1 day, weekly 7 days, every two weeks 14 days; monthly keeps the day of the month of the first session, and in a month without that day falls on its last day (31/01, 28/02, 31/03...). Every session of a series keeps the time, duration, type and notes of the first. A series ending on a date has at most 104 sessions as well.

## Acceptance criteria

**Schedule**

- **AC-1** · Given a psychologist with the active patient "Maria Oliveira", when she schedules on 2026-12-16 at 14:00, with the duration and type unchanged, then the API answers 201, the appointment is stored in her account starting at 2026-12-16T17:00:00Z with 50 minutes, type "Atendimento" and status scheduled, and the screen opens the day of 2026-12-16 in `/schedule` with "Atendimento agendado." and the appointment at "14:00–14:50 · Maria Oliveira".
- **AC-2** · Given the form with "Repetir" set to "Semanalmente" and "Após 10 sessões", on 2026-12-16 at 14:00, when the psychologist looks at the form before saving, then it shows "Serão criados 10 atendimentos, de 16/12/2026 a 17/02/2027.", and the text follows each change of the frequency, the end or the first date.
- **AC-3** · Given that same form, when the psychologist saves, then the API answers 201 with the 10 appointments of one series, a week apart at 14:00 in Brasília time (2026-12-16T17:00:00Z to 2027-02-17T17:00:00Z), and the screen shows "10 atendimentos agendados.".
- **AC-4** · Given a series "Mensalmente" starting on 2027-01-31 with 4 sessions, when it is scheduled, then the sessions fall on 2027-01-31, 2027-02-28, 2027-03-31 and 2027-04-30.
- **AC-5** · Given a series "A cada 2 semanas" starting on 2026-12-16 and ending "Em" 2027-01-13, when it is scheduled, then 3 appointments are created (2026-12-16, 2026-12-30 and 2027-01-13): the end date is included.
- **AC-6** · Given a series with 105 sessions, or ending more than one year after the first session, or ending on a date that would give more than 104 sessions, when it is sent, then the API answers 400 with the message of the field ("Informe de 2 a 104 sessões." or "Informe uma data final até um ano depois da primeira sessão.") and creates nothing.

**Clashes**

- **AC-7** · Given an appointment of the psychologist on 2026-12-16 from 14:00 to 14:50 with "Maria Oliveira", when she schedules another one on the same day from 14:30, then the API answers 409 with `{ message: "Este horário coincide com outro atendimento.", conflicts: [...] }`, each conflict with the start of the session being scheduled and the id, start, end and name shown of the patient of the appointment it clashes with, and creates nothing; the screen shows "Este horário coincide com: 16/12/2026 14:00–14:50 · Maria Oliveira." with the buttons "Agendar mesmo assim" and "Escolher outro horário".
- **AC-8** · Given the clash warning of AC-7, when she chooses "Agendar mesmo assim", then the request is sent again with `allowOverlap: true`, the API answers 201 and the schedule shows both appointments.
- **AC-9** · Given the clash warning of AC-7, when she chooses "Escolher outro horário", then the warning closes, nothing is sent and the form keeps what she typed.
- **AC-10** · Given a series in which 2 of the 10 sessions clash with other appointments, when it is sent, then the warning lists the 2 clashing sessions with the appointments they clash with, and "Agendar mesmo assim" creates the 10.
- **AC-11** · Given an appointment from 14:00 to 14:50, when another is scheduled at 14:50 on the same day, then the API answers 201 without a warning: an appointment that starts when another ends does not clash.

**See the schedule**

- **AC-12** · Given appointments on several days, when the psychologist opens `/schedule`, then the week view of the current week (Monday to Sunday, in Brasília time) shows each day with its appointments sorted by the start, each as "HH:MM–HH:MM · <name shown of the patient> · <type>", and the buttons "Hoje", "Anterior" and "Próxima" move the week.
- **AC-13** · Given the week view, when she chooses "Dia", then only the appointments of the chosen day are shown, and the URL keeps the view and the date (`/schedule?view=day&date=2026-12-16`), so a reload shows the same.
- **AC-14** · Given appointments of several patients, when she chooses "Maria Oliveira" in "Filtrar por paciente", then only Maria's appointments are shown, and "Todos os pacientes" removes the filter.
- **AC-15** · Given a week without appointments, when it is shown, then it says "Nenhum atendimento nesta semana." (or "Nenhum atendimento neste dia." in the day view) with the button "Agendar atendimento", which opens `/schedule/new` with that date filled in.
- **AC-16** · Given an appointment at 2026-12-16T23:30:00Z, when the schedule is opened in a browser in another time zone (e.g. Lisbon), then it appears on 16/12/2026 at 20:30, as in Brasília: dates and times on the screen and in the form are always in Brasília time.
- **AC-17** · Given a list request with `from` after `to`, a period over 42 days or a date that is not real, when it is sent, then the API answers 400 with "Informe um período de até 42 dias." or "Informe uma data válida.".

**Errors and access**

- **AC-18** · Given invalid fields (no patient, a date that is not real, a time out of 00:00–23:59, a duration out of 10–480, a type out of the list, notes over 2,000 characters), when the form is saved, then each message of the fields table appears under its field, what was typed is kept and nothing is sent; the API answers 400 with the same messages for the same data.
- **AC-19** · Given an inactive patient, or a patient of another account, when an appointment for them is sent, then the API answers 400 with "Escolha um paciente ativo." in the patient field and creates nothing; inactive patients are not offered in the form.
- **AC-20** · Given an appointment of another account, or an id that does not exist or is not valid, when it is read, then the API answers 404 "Atendimento não encontrado." and changes nothing; the list never includes appointments of another account, even with the `patientId` of a patient of that account.
- **AC-21** · Given no valid access token, when any appointment route is called, then the API answers 401 "Entre para continuar." (SPEC-002); on the web, `/schedule` without a session opens `/sign-in?next=/schedule`.
- **AC-22** · Given an account id, a series id or a status sent in the body, when an appointment is created, then they are ignored: the account is the one of the token, a series is only created by "Repetir" and every new appointment is scheduled.
- **AC-23** · Given a network failure or a 5xx answer while saving, when the psychologist saves, then the screen shows "Algo deu errado. Tente novamente em instantes." and keeps what she typed.
- **AC-24** · Given any error of these routes, then no log line carries a patient name, notes or other personal data, and no error answer carries them either, except the clash warning of AC-7, which only lists appointments of the psychologist's own account to her.

## Out of scope

- Payment status, fee and amounts received of each appointment: US-004, with its own spec. The prototype's tabs "Novo atendimento" and "Atendimentos", which mixed schedule and payment, are replaced by `/schedule`; the payment screens come with US-004.
- Appointments without a registered patient (lectures, courses, consulting): another story, if the owner wants it (decided on 2026-12-14).
- Google Calendar sync, reminders to the patient, video call links: after the MVP.
- Rescheduling and cancelling one appointment or the following ones of a series, and cancelled appointments in the history: SPEC-006, of the same story.
- Extending a series beyond its end or changing its frequency: a new series is scheduled.
- Room bookings of a clinic (Phase 2) and the schedule seen by anyone other than the psychologist.
- The patient record (SPEC-004) showing the patient's appointments: the schedule filter by patient covers it for now.

## Risks and questions

- Decided on 2026-12-14 (owner): only appointments of a registered patient; monthly by calendar month; series up to one year and 104 sessions.
- Decided by the agent, open to the owner (blocks no AC): the four types of AC-18's list are the prototype's types that name a patient; past dates are accepted; the week starts on Monday; the list period is capped at 42 days (six weeks of a month view later).
- Appointments get a status (scheduled now; cancelled with SPEC-006), and the clash check counts only scheduled ones.
- Brazil has no daylight saving time since 2019; if it returns, AC-16's rule (Brasília time on the screen) keeps working, but a series that crosses the change keeps the same time in Brasília, not the same UTC time (blocks no AC).
- The appointment notes are clinical content (AGENTS.md): they are read only by the psychologist and never logged (AC-24).

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `38-schedule-appointments` (#38). API in `apps/api/test/appointments.e2e-spec.ts` (e2e), rules in `packages/shared/src/appointments.test.ts` (shared), screens in `apps/web/src/pages/schedule/` (`AppointmentFormPage.test.tsx`, `SchedulePage.test.tsx`, `AppointmentPage.test.tsx`).

| Criterion | Test | Status |
| --------- | ---- | ------ |
| AC-1 | e2e · AC-1; shared · AC-1 (2); `AppointmentFormPage.test.tsx` · AC-1 (2, one opening the schedule with the message and the appointment) | ✅ |
| AC-2 | shared · AC-2 (2); `AppointmentFormPage.test.tsx` · AC-2 (4: the count and each change of the end, the frequency and the first date) | ✅ |
| AC-3 | e2e · AC-3; `AppointmentFormPage.test.tsx` · AC-3 (2, the count as a toast since #89) | ✅ |
| AC-4 | e2e · AC-4; shared · AC-4 | ✅ |
| AC-5 | e2e · AC-5; shared · AC-5 | ✅ |
| AC-6 | e2e · AC-6; shared · AC-6 (5, with the one-year limit also for "Após N sessões" and Portuguese messages for a malformed series); `AppointmentFormPage.test.tsx` · AC-6 | ✅ |
| AC-7 | e2e · AC-7; `AppointmentFormPage.test.tsx` · AC-7 | ✅ |
| AC-8 | e2e · AC-8; `AppointmentFormPage.test.tsx` · AC-8 (4: the resend, both appointments in the schedule, and a change after the warning closes it and is checked again) | ✅ |
| AC-9 | `AppointmentFormPage.test.tsx` · AC-9 | ✅ |
| AC-10 | e2e · AC-10 (2); `AppointmentFormPage.test.tsx` · AC-10 | ✅ |
| AC-11 | e2e · AC-11 (2, also a cancelled appointment does not clash) | ✅ |
| AC-12 | e2e · AC-12; shared · AC-12 (2); `SchedulePage.test.tsx` · AC-12 (4) | ✅ |
| AC-13 | `SchedulePage.test.tsx` · AC-13 (2) | ✅ |
| AC-14 | e2e · AC-14; `SchedulePage.test.tsx` · AC-14 (2) | ✅ |
| AC-15 | `SchedulePage.test.tsx` · AC-15 (2, week and day); `AppointmentFormPage.test.tsx` · AC-15 | ✅ |
| AC-16 | e2e · AC-16; shared · AC-16 (2, in Lisbon); `SchedulePage.test.tsx` · AC-16 | ✅ |
| AC-17 | e2e · AC-17; shared · AC-17 (2) | ✅ |
| AC-18 | e2e · AC-18 (2, also a series without a date); shared · AC-18 (3); `AppointmentFormPage.test.tsx` · AC-18 (4) | ✅ |
| AC-19 | e2e · AC-19 (2); `AppointmentFormPage.test.tsx` · AC-19 (2) | ✅ |
| AC-20 | e2e · AC-20 (3); `AppointmentPage.test.tsx` · AC-20 (2) | ✅ |
| AC-21 | e2e · AC-21; `apps/web/src/App.test.tsx` · AC-21 | ✅ |
| AC-22 | e2e · AC-22; shared · AC-22 | ✅ |
| AC-23 | `AppointmentFormPage.test.tsx` · AC-23 (2, also the patients that could not be loaded) | ✅ |
| AC-24 | e2e · AC-24 (4: clash, inactive patient, invalid fields, another account's read) | ✅ |

Notes:

- The type of AC-18 cannot be invalid on the screen (a select): only the API and the shared schema test it.
- A `patientId` that is not a UUID in the list answers an empty list, as one of another account (AC-20).
- An end date that gives too many sessions answers under `repeat.until`; a series ending "Após N sessões" more than one year later answers the end-date message under `repeat.count`.
- The patient pickers show the first 100 patients and find the others by name in the API (#40).
- The clash check and the insert are not one transaction: two requests at the same moment may both pass, which only skips the warning (comment in `AppointmentsService`).
- Manual check through the Vite proxy with a signed-in user: a weekly series of 3, the 409 on a clash and the list of the week; the API log had no name or notes.
