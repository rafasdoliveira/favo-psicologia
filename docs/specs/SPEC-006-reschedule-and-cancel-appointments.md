# SPEC-006 · Reschedule and cancel appointments

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-14
- **Date:** 2026-12-14
- **User story:** US-003 (#13)
- **Issue:** #39
- **Type:** feat
- **Area:** `apps/api` (`appointments` module of SPEC-005), `packages/shared` (change schemas), `apps/web` (appointment page `/schedule/:id`)
- **Source:** US-003 (#13); split from SPEC-005 on 2026-12-14 to keep each spec deliverable on its own
- **Related ADRs:** ADR-022, ADR-023

## Problem

Patients miss sessions, ask to move them and leave therapy, and a recurring series scheduled months ahead (SPEC-005) has to follow these changes. In the prototype `psycho` each appointment of a repetition was changed one by one, and a cancelled appointment either disappeared or only changed its payment status, so the psychologist lost track of how many sessions were missed. She needs to move or cancel one session or the rest of a series at once, keeping the cancelled ones in the history.

## Users

- **Psychologist with an account:** reschedules and cancels several times a week, often on a phone. Changes only the appointments of her own account (ADR-022).
- **Platform admin:** never sees or changes appointments (ADR-023).

## Contracts and integrations

These routes are created by this spec in `apps/api`, next to the ones of SPEC-005. They require the access token (SPEC-002), and the account is always the one of the token.

| Method | Path | Use |
| ------ | ---- | --- |
| PUT | `/api/appointments/:id` | Changes date, time, duration, type and notes of one appointment (`scope: "this"`) or of it and the following ones of its series (`scope: "following"`); `allowOverlap` as in SPEC-005 |
| POST | `/api/appointments/:id/cancel` | Cancels one appointment or it and the following ones of its series (`scope`) |
| GET | `/api/appointments/:id` | SPEC-005: the appointment and its series |

The fields and their messages are the ones of SPEC-005; the patient of an appointment does not change. On `/schedule/:id` the appointment shows the buttons "Remarcar" and "Cancelar atendimento"; for an appointment of a series, saving or cancelling asks "Somente este" or "Este e os seguintes". "The following ones" are the appointments of the same series that start after this one, in the order of the series.

## Acceptance criteria

- **AC-1** · Given an appointment of a series, when the psychologist changes it to 2026-12-17 at 15:00 and chooses "Somente este", then only that appointment changes, it stays in the series, and the screen shows "Atendimento atualizado.".
- **AC-2** · Given the 4th of 10 weekly sessions on Wednesdays at 14:00, when she moves it to Thursday at 15:00 and chooses "Este e os seguintes", then the 4th to the 10th sessions move by the same difference (one day and one hour later), keeping the interval between them, the 1st to the 3rd stay as they were, and the screen shows "7 atendimentos atualizados.".
- **AC-3** · Given the 4th of 10 sessions of a series, when its duration, type or notes are changed with "Este e os seguintes", then the 4th to the 10th get the new values and the 1st to the 3rd keep theirs.
- **AC-4** · Given a rescheduling that clashes with other appointments, when it is sent, then the API answers 409 with the clash warning of SPEC-005 (AC-7 to AC-9) before anything changes, and "Salvar mesmo assim" sends the change again with `allowOverlap: true`.
- **AC-5** · Given an appointment, when the psychologist chooses "Cancelar atendimento" and confirms "Cancelar somente este" (or "Cancelar este e os seguintes" for one of a series), then those appointments get the status cancelled with the moment of cancellation, stay in the schedule with the label "Cancelado" and the text struck through, and the screen shows "Atendimento cancelado." (or "N atendimentos cancelados."). Nothing is deleted.
- **AC-6** · Given a cancelled appointment from 14:00 to 14:50, when another is scheduled at 14:00 on the same day, then the API answers 201 without a warning: cancelled appointments never clash.
- **AC-7** · Given a cancelled appointment, when a change or a new cancellation of it is sent, then the API answers 409 "Este atendimento foi cancelado e não pode ser alterado." and changes nothing; on the screen, a cancelled appointment shows no edit or cancel button.
- **AC-8** · Given "Este e os seguintes" on a series in which some of the following sessions were already cancelled, when the change or the cancellation is applied, then the cancelled ones are left as they were and only the scheduled ones change.
- **AC-9** · Given an appointment of another account, or an id that does not exist or is not valid, when it is changed or cancelled, then the API answers 404 "Atendimento não encontrado." and changes nothing.
- **AC-10** · Given a change with invalid fields (the fields table of SPEC-005) or a `scope` other than `this` or `following`, when it is sent, then the API answers 400 with the message of each field ("Escolha se a mudança vale para este ou para os seguintes." for the scope) and changes nothing; the screen shows the field messages as in SPEC-005 (AC-18).
- **AC-11** · Given "Este e os seguintes" on an appointment that is not part of a series, when it is sent, then it is treated as "Somente este": the screen only offers the choice for an appointment of a series.
- **AC-12** · Given an account id, a series id, a patient id or a status sent in the body of a change, when it is applied, then they are ignored: the appointment keeps its account, series and patient, and the status only changes through the cancellation.
- **AC-13** · Given no valid access token, when the change or the cancel route is called, then the API answers 401 "Entre para continuar." (SPEC-002).
- **AC-14** · Given a network failure or a 5xx answer while saving a change or cancelling, when it happens, then the screen shows "Algo deu errado. Tente novamente em instantes." and keeps what was typed, and the appointment stays as it was on the screen.
- **AC-15** · Given any error of these routes, then no log line or error answer carries a patient name, notes or other personal data, except the clash warning, which only lists appointments of the psychologist's own account to her.

## Out of scope

- Scheduling and seeing the schedule: SPEC-005.
- Changing the patient of an appointment: cancel it and schedule another.
- Reactivating a cancelled appointment, and cancelling a whole series from its first session regardless of the one opened: a new one is scheduled; "Este e os seguintes" from the first session covers the whole series.
- Extending a series or changing its frequency.
- The payment of a cancelled appointment (charge or not): US-004.
- Notifying the patient of the change: after the MVP.

## Risks and questions

- The glossary's payment status has `cancelled`, which in the prototype also meant a cancelled appointment. Here cancelling is the appointment's status; whether a cancelled appointment's payment becomes "Cancelado" is for US-004's spec (blocks no AC).
- Moving "this and the following" by the same difference keeps the interval of the series, but a monthly series moved by days may leave the rule "same day of the month"; that is accepted, as the sessions are already dated (blocks no AC).
- Depends on SPEC-005 being implemented first (the module, the series and the clash rule).

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `39-reschedule-and-cancel-appointments` (#39). API in `apps/api/test/appointment-changes.e2e-spec.ts` (e2e), rules in `packages/shared/src/appointments.test.ts` (shared), screens in `apps/web/src/pages/schedule/AppointmentChanges.test.tsx` (web) and `SchedulePage.test.tsx`.

| Criterion | Test | Status |
| --------- | ---- | ------ |
| AC-1 | e2e · AC-1; web · AC-1 | ✅ |
| AC-2 | e2e · AC-2; shared · AC-2 (2); web · AC-2 | ✅ |
| AC-3 | e2e · AC-3 (3, also what each session had of its own is kept) | ✅ |
| AC-4 | e2e · AC-4 (4); web · AC-4 (3) | ✅ |
| AC-5 | e2e · AC-5 (2); web · AC-5 (3); `SchedulePage.test.tsx` · SPEC-006 AC-5 | ✅ |
| AC-6 | e2e · AC-6 | ✅ |
| AC-7 | e2e · AC-7 (3, also two cancellations at once); web · AC-7 (3) | ✅ |
| AC-8 | e2e · AC-8 (2) | ✅ |
| AC-9 | e2e · AC-9 (6) | ✅ |
| AC-10 | e2e · AC-10 (4); shared · AC-10 (8); web · AC-10 | ✅ |
| AC-11 | e2e · AC-11 (2); web · AC-11 (2) | ✅ |
| AC-12 | e2e · AC-12; shared · AC-12 | ✅ |
| AC-13 | e2e · AC-13 (2) | ✅ |
| AC-14 | web · AC-14 (6) | ✅ |
| AC-15 | e2e · AC-15 (4) | ✅ |

Notes:

- With "Este e os seguintes", the following sessions get only the fields that were changed: moving the time does not overwrite the notes, duration or type each one has of its own.
- The clash is checked only when the date, the time or the duration changes, and the appointments being moved do not clash with one another.
- A change must carry every field: one left out answers 400 instead of going back to a default or erasing the notes.
- "Este e os seguintes" without any change from the opened appointment updates and counts only that one.
- Accepted limits: the sessions moved together are not checked against one another at their new times.
- A form left open while the appointment is changed elsewhere (#44): the change carries the `revision` that was opened, and the API answers 409 "Este atendimento foi alterado em outra aba ou aparelho. Confira os dados atuais antes de salvar de novo." without changing anything. The screen shows the current data, keeps what was typed and gives the other fields their current value; saving again goes over it. A following session changed at the same moment is read again instead of overwritten. A save whose answer was lost in the network is also refused as out of date when repeated. The fee and the payment do not count as a change, as the form does not send them. e2e and web · #44.
- Appointment dates go from 1900 to 2100: a year typed by halves (0202) answered 500.
