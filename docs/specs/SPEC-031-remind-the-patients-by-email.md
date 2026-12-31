# SPEC-031 · Remind the patients by e-mail

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-019 (#199)
- **Issue:** #207
- **Type:** feat
- **Area:** `apps/api` (new `reminders` module; `patients`, `appointments` and `mail`), `packages/shared`, `apps/web` (`/schedule`, the registration of the patient and two public pages)
- **Source:** US-019 (#199); prototype approved by the owner on 2026-12-30 (sections "Psicólogo · Agenda", "Paciente · Lista e cadastro" and "Celular · Pacientes")
- **Related ADRs:** ADR-022, ADR-023, ADR-025, ADR-030 (proposed)

## Problem

A forgotten session is an hour lost, for the patient and for the psychologist, who today writes to each patient the day before. The system knows the schedule and the e-mails, but does not know who accepts to be reminded, and has nothing that sends at a given time.

## Users

- **Psychologist with an account:** turns the reminders on once and sees the answers in the schedule.
- **Patient, or guardian of a minor:** reads the e-mail and answers on the phone, without an account.
- **Platform admin:** never sees any of this (ADR-023).

## Contracts and integrations

| Method | Path | Use |
| ------ | ---- | --- |
| GET, PUT | `/api/schedule-settings` (SPEC-030) | `reminders: { enabled, daysBefore: 1 \| 2, asksAnswer }`, the name shown in the e-mail, and `remindersAvailable` (AC-22) |
| POST, PUT, GET | `/api/patients` (SPEC-004) | Takes `acceptsReminders` and gives `remindersAcceptedAt`; left out of a change, the choice stays as it is |
| GET | `/api/appointments` (SPEC-005) | Each one now has `reminderAnswer`: `confirmed`, `declined` or `null` |
| GET, POST | `/api/reminders/declined`, `/api/reminders/declined/seen` | Who said they are not coming and she has not seen yet |
| POST | `/api/reminder-links/read` | **Public.** `{ token }`: the day, the time, the duration, the name of the professional and the answer |
| POST | `/api/reminder-links/answer` | **Public.** `{ token, answer }` |
| POST | `/api/reminder-links/stop` | **Public.** `{ token }`: stops the reminders |

The e-mail goes out through the `mail` module (ADR-025), at most once for each time of a session. What sends it runs inside the API (ADR-030, proposed).

**Who receives:** the patient; for a minor on that day, the first guardian with an e-mail. Only with the reminders accepted.

## Acceptance criteria

**Settings**

- **AC-1** · Given "Horários e lembretes", when it opens, then "Lembretes ao paciente" shows "Enviar lembrete por e-mail", unchecked at first, "Quando enviar" ("1 dia antes" or "2 dias antes"), "Resposta" ("Pedir confirmação" or "Só lembrar"), what the patient reads, with her name, "O e-mail não cita psicologia nem o tipo de atendimento." who receives, and that the acceptance is recorded in the registration of each patient.

**Consent**

- **AC-2** · Given the registration of a patient, when it is created or edited, then "Aceita receber lembretes por e-mail" is there, unchecked for a new one; saved, the record shows "Lembretes por e-mail: Aceitou em 09/03/2026", or "Não aceitou".
- **AC-3** · Given it checked without an e-mail of who would receive (the patient, or a guardian of a minor), when it is saved, then it says "Informe o e-mail de quem vai receber os lembretes." and nothing is saved; the same when the e-mail of who had accepted is taken away, even if the choice is left out of what is sent.
- **AC-4** · Given a patient who stopped the reminders by the link while the form was open, when the form is saved without touching that option, then they stay stopped.

**Sending**

- **AC-5** · Given the reminders on, one day before, and a session tomorrow of a patient who accepted, when it is 08:00 in Brasília, then the patient gets one e-mail with the subject "Seu horário de amanhã", from "Favo, em nome de Helena Prado", with "Olá, Beatriz.", "Você tem um horário com Helena Prado amanhã, quinta-feira, 31/12/2026, às 09:00.", "Responder" and "Não quer mais receber? Cancele os lembretes.".
- **AC-6** · Given "2 dias antes", then the e-mail goes out two days before, with the subject "Seu horário de 31/12" and without "amanhã"; given "Só lembrar", it has no "Responder".
- **AC-7** · Given a patient under 18, then the e-mail goes to the first guardian with an e-mail, greets the guardian, and never says the name of the patient.
- **AC-8** · Given the reminders off, a patient who did not accept or has no e-mail, a session cancelled, or an account deactivated, then nothing is sent, even when it changed after the check that found the session began.
- **AC-9** · Given two instances of the API, or the check running again, when both look at the same session, then only one e-mail goes out; a session moved to another time gets a new one for that time, even if it goes back to the first one, and the links of the earlier e-mail only stop the reminders.
- **AC-10** · Given the mail provider refusing, then it is tried 3 times in all, at least 30 minutes apart, and the failure of one does not stop the others; given no answer from the provider, it is not tried again, since it may have gone out.
- **AC-11** · Given the time between 21:00 and 08:00, or the day of the session itself, then nothing is sent; a check that is still sending at 21:00 stops.
- **AC-12** · Given any reminder, then it never has the words psychology, therapy, session, appointment type, fee or the name of the account, and a name with symbols of HTML is shown as text.

**Answer**

- **AC-13** · Given the link "Responder", when it opens (`/answer`), then it asks "Você vem?", with "Quinta, 31/12, às 09:00", "Com Helena Prado, 50 minutos.", "Confirmo", "Não vou poder ir" and "Sua resposta não cancela o horário. Quem atende recebe o aviso e fala com você."; opening it answers nothing by itself, and no name of a patient is shown.
- **AC-14** · Given "Confirmo", then it says "Horário confirmado" and "Você já pode fechar esta página."; given "Não vou poder ir", "Aviso enviado" and "Quem atende vai falar com você para remarcar. Você já pode fechar esta página."; the session stays scheduled in both. "Mudar resposta" lets them answer again until the session starts.
- **AC-15** · Given a link that does not exist, or of a session that was cancelled, moved or has started, then the page says "Este link não vale mais. Fale com quem atende você." and no answer is saved.
- **AC-16** · Given an answer, when she opens the schedule, then the session says "confirmou" or "não vai" beside its time, and its page says so too; a session moved later has no answer.
- **AC-17** · Given a "não vou" she has not seen, when she opens the schedule, then "Não vão comparecer", above the schedule, lists "Beatriz Sampaio avisou que não vai em 31/12." ("O responsável avisou que Theo Albuquerque não vai em 31/12." for a minor), each with the way to the appointment and "Já vi", which takes it away for good; nothing else does while the session is to come. It shows five at most, and "E mais 2.".

**Stopping**

- **AC-18** · Given "Cancele os lembretes", when it is opened (`/stop-reminders`) and confirmed, then it says "Lembretes cancelados", the patient no longer accepts them, and no other is sent; it works after the session too, and only opening the link stops nothing.

**Access and secrecy**

- **AC-19** · Given the answers and settings of another account, then they are never shown; given no access token, the routes that are not public answer 401; given the platform admin, 403.
- **AC-20** · Given a link, then only the hash of its token is stored, and the public routes limit the attempts of each IP; who goes past the limit reads why, with a way to try again.
- **AC-21** · Given any sending, answer or failure, then no line of the log carries a name, an e-mail or a token.

**Switch of the environment**

- **AC-22** · Given the API without `REMINDERS_ENABLED=true`, then it never looks for reminders to send, and "Horários e lembretes" says "Os lembretes por e-mail ainda não estão disponíveis. Quando estiverem, você os liga aqui." in place of the options; given another value than `true` or `false`, the API does not start.

## Out of scope

- WhatsApp and SMS; the reminder in the calendar of the patient.
- An e-mail to the psychologist with the answer: she sees it in the schedule.
- A message written by her, or another hour to send.
- Rescheduling by the patient.

## Risks and questions

Implemented while in review, by the owner's order of 2026-12-30. Decided by the agent where the prototype does not answer; none blocks a criterion:

- **The approved e-mail greets the patient by the first name**, and ADR-025 says that e-mails carry no patient names. ADR-030 (proposed) makes this exception. Until it is accepted, the reminders stay off in production: `REMINDERS_ENABLED` is off unless the environment turns it on (AC-22). The acceptance of a patient can be recorded meanwhile.
- The hours to send (from 08:00 to 21:00) and the options other than the ones drawn ("2 dias antes", "Só lembrar") were chosen by the agent.
- **Who is not coming stays on the schedule until she marks it (AC-17):** the story asks for a notice, and one that leaves by itself could be missed, and with it the free hour. The approved prototype has no such list.
- If the API stops between taking a session and sending, that reminder is lost, rather than sent twice.
- A reminder may be sent hours after the session is scheduled, when it is scheduled the day before.
- Whoever accepted as a guardian accepted for a minor: when the patient turns 18, the reminders go to the patient's own e-mail, if there is one. Whether to ask again goes with the privacy policy (#100).
- The psychologist records the acceptance of somebody else: how she got it is up to her, and the e-mail always has the way out.
- The terms and the privacy policy have to name the reminders and Resend before production (#100).

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `205-receipts-hours-and-reminders`. Tests: `apps/api/test/reminders.e2e-spec.ts` (e2e), `apps/api/src/reminders/reminder-email.spec.ts`, `reminder-sender.service.spec.ts` and `apps/api/src/appointments/reminders-enabled.spec.ts` (unit), `packages/shared/src/reminders.test.ts` (shared), `apps/web/src/pages/schedule/ReminderAnswers.test.tsx` (schedule), `apps/web/src/pages/ReminderPages.test.tsx` (pages), `apps/web/src/pages/patients/PatientDrawer.test.tsx` (form), `apps/web/src/pages/patients/PatientLayout.test.tsx` (record), `apps/web/src/pages/schedule/ScheduleSettingsPage.test.tsx` (settings).

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | e2e · AC-1; settings · AC-1 | ✅ |
| AC-2 | e2e · AC-2; shared · AC-2; form · AC-2; record · AC-2 | ✅ |
| AC-3 | e2e · AC-3; shared · AC-3; form · AC-3 | ✅ |
| AC-4 | e2e · AC-4; shared · AC-4; form · AC-4 | ✅ |
| AC-5 | e2e · AC-5; unit · AC-5 | ✅ |
| AC-6 | e2e · AC-6; unit · AC-6 | ✅ |
| AC-7 | e2e · AC-7 | ✅ |
| AC-8 | e2e · AC-8 | ✅ |
| AC-9 | e2e · AC-9 | ✅ |
| AC-10 | e2e · AC-10 | ✅ |
| AC-11 | e2e · AC-11 | ✅ |
| AC-12 | e2e · AC-12 | ✅ |
| AC-13 | e2e · AC-13; pages · AC-13 | ✅ |
| AC-14 | e2e · AC-14; shared · AC-14; pages · AC-14 | ✅ |
| AC-15 | e2e · AC-15; pages · AC-15 | ✅ |
| AC-16 | e2e · AC-16; schedule · AC-16 | ✅ |
| AC-17 | e2e · AC-17; shared · AC-17; schedule · AC-17 | ✅ |
| AC-18 | e2e · AC-18; pages · AC-18 | ✅ |
| AC-19 | e2e · AC-19 | ✅ |
| AC-20 | e2e · AC-20; pages · AC-20 | ✅ |
| AC-21 | e2e · AC-21 | ✅ |
| AC-22 | unit · AC-22; settings · AC-22 | ✅ |
