# SPEC-011 · Write and read progress notes

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-16
- **Date:** 2026-12-16
- **User story:** US-006 (#16)
- **Issue:** #60
- **Type:** feat
- **Area:** `apps/api` (`records` and `appointments` modules), `packages/shared` (schemas, messages and types), `apps/web` (pages under `/patients/:id/notes`, page of the patient and page of the appointment)
- **Source:** US-006 (#16); rules of the prototype `psycho` (private repository, checked on 2026-12-14)
- **Related ADRs:** ADR-022, ADR-023

## Problem

After each session the psychologist writes down what happened, and reads it before the next one. The record must be kept by law of the profession (Resolution CFP 001/2009), and the new system has no place for it yet: the prototype had one, where a note was tied to the patient's name as text and could be deleted.

## Users

- **Psychologist with an account:** writes after each session, several times a day, on a computer or phone. Only who started the patient's anamnesis (SPEC-009, AC-19) writes and reads the notes.
- **Platform admin:** never sees a note, nor that it exists (ADR-023).

## Contracts and integrations

The routes under `/api/patients` are created by this spec in `apps/api`. They require the access token (SPEC-002); the account and the psychologist are always the ones of the token.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/patients/:id/progress-notes?page=<n>&size=<n>` | The notes of the patient with their text, the most recent session first; `page` and `size` as in SPEC-004; the answer carries the total number |
| POST | `/api/patients/:id/progress-notes` | `{ id, date, time, text, appointmentId }`: writes a note; `id` is a UUID made by the screen and `appointmentId` is optional |
| GET | `/api/patients/:id/progress-notes/appointments` | The sessions a note can be linked to: the 20 most recent of the patient that already started, are not cancelled and have no note |
| GET | `/api/appointments/:id` | SPEC-005; gains `progressNoteId`, the note linked to the session, or null when there is none or it belongs to someone else |

- A note has the date and time of the session, the text and, optionally, the appointment. An appointment has at most one note.
- The same `id` sent twice creates one note only: a note is never deleted, so a save repeated after a network failure cannot leave two.

**Fields**

| Field (screen) | Rule | Message when it fails |
| -------------- | ---- | --------------------- |
| Data | Required, a real date from 1900 on | "Informe uma data válida." |
| Horário | Required, `HH:MM`, in Brasília time | "Informe um horário válido." |
| Data and Horário | Not after now | "A sessão ainda não aconteceu." (under Data) |
| Evolução | Required, up to 20,000 characters, line breaks kept | "Escreva a evolução." / "Use até 20.000 caracteres." |
| Atendimento | Optional, one that can be linked | "Escolha um atendimento deste paciente que já começou." |

Web routes, behind the sign-in: `/patients/:id/notes` and `/patients/:id/notes/new`, with `?appointmentId=<id>`.

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**Writing**

- **AC-1** · Given a patient whose anamnesis was started, when the psychologist chooses "Escrever evolução" in the patient's page, fills in date, time and text and chooses "Salvar evolução", then the API stores the note and answers 201, and `/patients/<id>/notes` opens with the note and "Evolução salva.".
- **AC-2** · Given the form, when it opens without an appointment, then Data and Horário have the current date and time in Brasília and Atendimento shows "Sem atendimento".
- **AC-3** · Given sessions that can be linked, when one is chosen in Atendimento, then Data and Horário take the ones of the session and can still be changed, and the note is stored linked to it.
- **AC-4** · Given the page of an appointment that started and is not cancelled, when "Escrever evolução" is chosen, then the form opens with that appointment chosen, even if it is not among the 20 most recent; when the appointment already has a note of hers, the page shows "Ver evoluções", which leads to `/patients/<id>/notes`, instead.
- **AC-5** · Given an appointment that has not started or is cancelled, when its page is opened, then neither link is shown.
- **AC-6** · Given a patient without an anamnesis, when a note is sent, then the API answers 409 "Preencha a anamnese antes de escrever a evolução." and stores nothing; the patient's page and the form show that message with the link "Preencher anamnese", and the form shows no fields.
- **AC-7** · Given an anamnesis started and not finished, or an inactive patient, when a note is sent, then it is stored.
- **AC-8** · Given a field against its rule, when the note is sent, then the API answers 400 with `{ message: "Confira os campos destacados.", fields }` and stores nothing, and the screen shows the message under the field and keeps what was typed.
- **AC-9** · Given an appointment of another patient or account, not started, cancelled or that does not exist, when a note is sent with it, then the API answers 400 with the message of Atendimento, the same for all of them, and stores nothing.
- **AC-10** · Given an appointment that already has a note, when another is sent with it, then the API answers 409 "Este atendimento já tem uma evolução." and stores nothing; of two sent at the same time, only one is stored.
- **AC-11** · Given a note already stored, when the same `id` is sent again with the same content, then the API answers 200 with that note and creates no other; with different content, or an `id` used for another patient or by someone else, it answers 409 "Esta evolução já foi salva. Copie o que digitou e recarregue a página." and nothing changes.
- **AC-12** · Given text typed and not saved, when she leaves by a link or the menu, then it asks "Sair sem salvar? O texto digitado será perdido.", with "Sair sem salvar" and "Continuar escrevendo"; when she closes or reloads the tab, the browser asks for confirmation.

**Reading**

- **AC-13** · Given notes of several sessions, some written later than others, when `/patients/<id>/notes` opens, then they are listed from the most recent session to the oldest, each with date and time in Brasília time, its whole text with the line breaks and, if linked, the link "Ver atendimento".
- **AC-14** · Given more than 10 notes, when the page opens, then it shows 10 (or 20 or 50, as chosen; #125, it was 20 until then) and how to go to the next and previous ones; a `page` past the end shows the last one.
- **AC-15** · Given a patient without notes, when the page opens, then it shows "Nenhuma evolução ainda.".
- **AC-16** · Given the patient's page, then the "Evoluções" section shows how many notes there are and the date of the last session with one ("3 evoluções · última em 16/12/2026"), or "Nenhuma evolução ainda.", with the links "Ver evoluções" and "Escrever evolução".
- **AC-17** · Given a linked appointment that is rescheduled or cancelled afterwards, when the notes are read, then the note keeps its date, time, text and link.

**Errors and access**

- **AC-18** · Given a network failure or a 5xx answer when saving, then what was typed is kept, with "Algo deu errado. Tente novamente em instantes."; when the list does not load, that message is shown with "Tentar novamente".
- **AC-19** · Given a patient of another account, or an `id` that does not exist or is not valid, when any route under `/api/patients/:id/progress-notes` is called, then the API answers 404 "Paciente não encontrado.".
- **AC-20** · Given another member of the same account, when they call any of those routes for a patient whose anamnesis the psychologist started, then the API answers 403 "Somente quem acompanha o paciente pode ver as evoluções.", without any text, date or number of notes, and `progressNoteId` is null in the appointment they read.
- **AC-21** · Given no valid access token, when any of those routes is called, then the API answers 401 "Entre para continuar.".
- **AC-22** · Given a note, when DELETE is called on `/api/patients/:id/progress-notes/:noteId`, then the API answers 404 and the note is still there: no route deletes it.
- **AC-23** · Given any request or error of these routes, then no log line or error answer carries the text of a note or the patient's name, the answers have `Cache-Control: no-store`, and the web app stores no text in `localStorage`, `sessionStorage` or `IndexedDB`.

## Out of scope

- Correcting a note and its history: SPEC-012, of the same story. Until then a note cannot be changed.
- Printing the notes or the whole record, searching in them and filtering by period.
- Templates, attachments, audio and formatted text.
- Draft of a note saved by itself while it is being written.
- Sharing notes with another professional, or handing over a patient.

## Risks and questions

Proposed by the agent and confirmed by the owner at the approval (2026-12-16); none blocks AC-1:

- **An anamnesis only started is enough (AC-6, AC-7):** the intake may take more than one session, and each one needs its note. The alternative is to require it to be finished.
- **One note per appointment (AC-10):** what is missing is added by a correction (SPEC-012), or in a note without an appointment.
- **The link to the appointment is optional and only for sessions that started (AC-9).**
- **Who writes is who started the anamnesis (AC-20):** today each account has one person. Sharing a patient between psychologists of a clinic needs its own story.
- The browser's back button, or a session ended in another tab (#56), loses the text without asking, as in SPEC-009.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Tests: `packages/shared/src/progress-notes.test.ts` (shared), `apps/api/test/progress-notes.e2e-spec.ts` (e2e) and `apps/web/src/pages/records/ProgressNotes.test.tsx` (web).

| Criterion | Tests |
| --------- | ----- |
| AC-1 | shared · AC-1; e2e · AC-1; web · AC-1 (2) |
| AC-2 | shared · AC-2 (3); web · AC-2 |
| AC-3 | e2e · AC-3 (3); web · AC-3 (2) |
| AC-4 | e2e · AC-4 (2); web · AC-4 (6), and AC-4 of `AppointmentPage.test.tsx` (2) |
| AC-5 | web · AC-5 of `AppointmentPage.test.tsx` (3) |
| AC-6 | e2e · AC-6; web · AC-6 (2) |
| AC-7 | e2e · AC-7 |
| AC-8 | shared · AC-8 (16); e2e · AC-8 (2); web · AC-8 |
| AC-9 | e2e · AC-9 (6); web · AC-9 |
| AC-10 | e2e · AC-10 (2); web · AC-10 |
| AC-11 | e2e · AC-11 (9); web · AC-11 (2) |
| AC-12 | web · AC-12 (5), and SPEC-011 AC-12 of `Dashboard.test.tsx` (menu) |
| AC-13 | e2e · AC-13; web · AC-13, and the timeline by month of #94 (3) |
| AC-14 | e2e · AC-14; web · AC-14 (2) |
| AC-15 | e2e · AC-15; web · AC-15 |
| AC-16 | shared · AC-16 (2); web · AC-16 (2) |
| AC-17 | e2e · AC-17 (2) |
| AC-18 | web · AC-18 (7) |
| AC-19 | e2e · AC-19 (9); web · AC-19 (2) |
| AC-20 | e2e · AC-20 (4); web · AC-20 (3) |
| AC-21 | e2e · AC-21 (3) |
| AC-22 | e2e · AC-22 |
| AC-23 | e2e · AC-23 (6); web · AC-23 |

Notes:

- The notes are in the table `progress_notes`, whose unique `appointment_id` decides between two notes of one session sent at once (AC-10).
- When the appointment of the address cannot be linked (AC-4), the form opens with "Sem atendimento" and says why under the field: ignoring it in silence would store a note without the link she asked for.
- The question of AC-12 is asked once there is text; a changed date or appointment alone is not worth asking.
