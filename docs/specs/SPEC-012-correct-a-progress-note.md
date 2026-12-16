# SPEC-012 · Correct a progress note

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-16
- **Date:** 2026-12-16
- **User story:** US-006 (#16)
- **Issue:** #61
- **Type:** feat
- **Area:** `apps/api` (`records` module), `packages/shared` (schemas, messages and types), `apps/web` (pages under `/patients/:id/notes`)
- **Source:** US-006 (#16); split from SPEC-011 on 2026-12-16 to keep each spec deliverable on its own
- **Related ADRs:** ADR-022, ADR-023

## Problem

A progress note may have a mistake or miss something remembered later. A clinical record cannot be silently rewritten: what was written has to remain, with the date it was changed (Resolution CFP 001/2009, "Sensitive data and security" in `AGENTS.md`). In the prototype `psycho` a wrong note was deleted and written again.

## Users

- **Psychologist with an account:** corrects now and then, usually soon after writing. Only who can read the notes of the patient (SPEC-011, AC-20).
- **Platform admin:** never sees a note, nor its history (ADR-023).

## Contracts and integrations

The routes are created by this spec in `apps/api`, with the access rules of SPEC-011, which comes first.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/patients/:id/progress-notes/:noteId` | One note, as it is now |
| POST | `/api/patients/:id/progress-notes/:noteId/corrections` | `{ version, date, time, text, appointmentId }`: the note corrected, over the version it was read in; creates the next one and answers the note |
| GET | `/api/patients/:id/progress-notes/:noteId/versions` | All the versions, the newest first: `{ number, date, time, text, appointmentId, savedAt, replacedAt }` |

- Version 1 is the note as it was written. The notes of SPEC-011 gain `version`, the number of the current one, and `correctedAt`, null when never corrected.
- The fields follow the rules and messages of SPEC-011. The appointment can be changed or taken out.

Web routes, behind the sign-in: `/patients/:id/notes/:noteId/edit` to correct and `/patients/:id/notes/:noteId/history` to read the versions.

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

- **AC-1** · Given a note, when the psychologist chooses "Corrigir", changes the text and chooses "Salvar correção", then the API stores version 2 and answers 201, and the list opens with the new text, "Corrigida em <DD/MM/AAAA> às <HH:MM>" and "Correção salva. O texto anterior continua no histórico.".
- **AC-2** · Given a note corrected, when its versions are read, then version 1 has the text, date, time and appointment exactly as written, with the moment it was saved and the one it was replaced.
- **AC-3** · Given a note with 3 versions, when "Ver histórico" is chosen, then the page shows "Versão 3 (atual)", "Versão 2" and "Versão 1", in this order, each with the date and time it was saved in Brasília time, the date and time of the session and the whole text.
- **AC-4** · Given a note never corrected, then "Ver histórico" and "Corrigida em" are not shown, and its list of versions has only version 1.
- **AC-5** · Given a correction without any change, when it is sent, then the API answers 400 "Nada foi alterado." and creates no version.
- **AC-6** · Given a field against the rules of SPEC-011, or an appointment that cannot be linked or has another note, when the correction is sent, then the API answers with the status and message of SPEC-011 (AC-8 to AC-10) and creates no version; the appointment the note already has is accepted even if it was cancelled or moved to the future afterwards.
- **AC-7** · Given a correction that changes the date, when the notes are listed, then the note is in the position of the new date.
- **AC-8** · Given the appointment taken out of a note, when another note is written for that appointment, then it is accepted.
- **AC-9** · Given a note corrected in another tab after being opened here, when a correction is sent, then the API answers 409 "Esta evolução foi alterada em outra aba ou aparelho. Copie o que digitou e recarregue a página." and creates no version, and what was typed is kept; of two corrections of the same version sent at the same time, only one is stored.
- **AC-10** · Given a correction being typed, when "Cancelar" or a link is chosen, then the confirmation of SPEC-011, AC-12 is shown if something was changed, and nothing is stored; while it is being sent, "Cancelar" is disabled.
- **AC-11** · Given any version, when PUT, PATCH or DELETE is called on the note or on its versions, then the API answers 404 and nothing changes.
- **AC-12** · Given a patient of another account or an `id` that does not exist or is not valid, then the three routes answer 404 "Paciente não encontrado."; another member of the same account gets the 403 of SPEC-011, AC-20; without a valid access token, 401 "Entre para continuar.".
- **AC-13** · Given a `noteId` that does not exist, is not valid or belongs to another patient, then the three routes answer 404 "Evolução não encontrada.", and the page shows it with the link "Ver evoluções".
- **AC-14** · Given a network failure or a 5xx answer when correcting, then what was typed is kept, with "Algo deu errado. Tente novamente em instantes."; when the history does not load, that message is shown with "Tentar novamente".
- **AC-15** · Given any request or error of these routes, then no log line or error answer carries the text of a note or the patient's name, and the answers have `Cache-Control: no-store`.

## Out of scope

- Writing and reading the notes: SPEC-011.
- Highlighting what changed between two versions, restoring an old one, and a reason for each correction.
- Deleting or cancelling a note, including one written for the wrong patient (see the question below).
- Printing the notes and their history.

## Risks and questions

Proposed by the agent and confirmed by the owner at the approval (2026-12-16); none blocks AC-1:

- **A note written for the wrong patient (out of scope):** it cannot be deleted or moved; she can correct the text to say it was written by mistake, but the text stays in the history of the wrong patient. Solving it needs a rule of its own, to be decided with the retention policy before production.
- **No reason asked for a correction (AC-1),** as in the anamnesis (SPEC-010).
- **No time limit to correct:** every change is in the history.
- Depends on SPEC-011 being implemented first.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Tests: `packages/shared/src/progress-notes.test.ts` (shared), `apps/api/test/progress-note-corrections.e2e-spec.ts` (e2e) and `apps/web/src/pages/records/ProgressNoteCorrection.test.tsx` (web).

| Criterion | Tests |
| --------- | ----- |
| AC-1 | shared · AC-1; e2e · AC-1 (2); web · AC-1 (5) |
| AC-2 | e2e · AC-2 |
| AC-3 | e2e · AC-3; web · AC-3 |
| AC-4 | e2e · AC-4; web · AC-4 |
| AC-5 | e2e · AC-5; web · AC-5 |
| AC-6 | shared · AC-6 (4); e2e · AC-6 (10); web · AC-6 (3) |
| AC-7 | e2e · AC-7 |
| AC-8 | e2e · AC-8 |
| AC-9 | e2e · AC-9 (2); web · AC-9 (2) |
| AC-10 | web · AC-10 (4) |
| AC-11 | e2e · AC-11 (9) |
| AC-12 | e2e · AC-12 (15) |
| AC-13 | e2e · AC-13 (9); web · AC-13 (2) |
| AC-14 | web · AC-14 (5) |
| AC-15 | e2e · AC-15 (6) |

Notes:

- After saving, the list opens in the page she came from; a note whose date changed may now be in another one (AC-7).
- The versions replaced are in the table `progress_note_versions`; the current one stays in `progress_notes`, which gained `version` and `corrected_at`.
- A correction whose answer was lost in a network failure may have been stored: trying again answers the 409 of AC-9, as in the anamnesis (SPEC-010), and the list shows the note corrected.
