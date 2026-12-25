# SPEC-010 · Print and correct the anamnesis

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-16
- **Date:** 2026-12-16
- **User story:** US-005 (#15)
- **Issue:** #55
- **Type:** feat
- **Area:** `apps/api` (`records` module of SPEC-009), `packages/shared` (messages and types), `apps/web` (page `/patients/:id/anamnesis`)
- **Source:** US-005 (#15); split from SPEC-009 on 2026-12-16 to keep each spec deliverable on its own
- **Related ADRs:** ADR-022, ADR-023

## Problem

A finished anamnesis is still used: the psychologist takes it on paper to a supervision or files it, and the family remembers something, or an answer was written wrong. In the prototype `psycho` an edit erased the previous text, which a clinical record cannot do: what was written has to remain, with the date it was changed (Resolution CFP 001/2009, "Sensitive data and security" in `AGENTS.md`).

## Users

- **Psychologist with an account:** prints or corrects now and then, usually on a computer. Only who filled in the anamnesis (SPEC-009, AC-19).
- **Platform admin:** never sees it, nor its history (ADR-023).

## Contracts and integrations

The routes are created by this spec in `apps/api`, with the access rules of SPEC-009.

| Method | Path | Use |
| ------ | ---- | --- |
| POST | `/api/patients/:id/anamnesis/corrections` | `{ revision, answers }`: all the answers, corrected; creates the next version of a finished anamnesis and answers what `GET /api/patients/:id/anamnesis` would |
| GET | `/api/patients/:id/anamnesis/versions` | The versions, the newest first: `{ number, savedAt }`, without answers |
| GET | `/api/patients/:id/anamnesis/versions/:number` | One version, with its answers |

- Version 1 is the anamnesis as it was finished; saves made before that are not versions.
- `GET /api/patients/:id/anamnesis` (SPEC-009) always answers the current version and gains `version`, its number (null before finishing).

Web routes, behind the sign-in: `/patients/:id/anamnesis?edit=1` to correct and `/patients/:id/anamnesis/versions/:number` to read a version.

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**Correcting**

- **AC-1** · Given a finished anamnesis, when the psychologist chooses "Corrigir respostas", changes an answer and chooses "Salvar correção", then the API stores version 2 with all the answers and answers 201, and the page shows the new answer with "Correção salva. A versão anterior continua no histórico.".
- **AC-2** · Given that correction, when version 1 is read, then every answer is exactly as it was finished, with its original date.
- **AC-3** · Given a correction without any change, when it is sent, then the API answers 400 "Nenhuma resposta foi alterada." and creates no version.
- **AC-4** · Given a correction that erases a required answer or breaks a rule of SPEC-009, when it is sent, then the API answers 400 with the message of SPEC-009 under the question ("Responda para finalizar." for the required one) and creates no version; what was typed is kept.
- **AC-5** · Given an anamnesis corrected in another tab after being opened here, when a correction is sent, then the API answers 409, creates no version, and the screen shows the message of SPEC-009, AC-14 and keeps what was typed; two corrections sent at the same time with the same `revision` create only one version.
- **AC-6** · Given an anamnesis not started or incomplete, when a correction is sent, then the API answers 409 "Finalize a anamnese antes de corrigir.".
- **AC-7** · Given a correction being typed, when she chooses "Cancelar" or leaves, then the confirmation of SPEC-009, AC-16 is shown if something was changed, and nothing is stored.

**History**

- **AC-8** · Given an anamnesis with 3 versions, when its page is opened, then "Histórico" lists "Versão 3 (atual)", "Versão 2" and "Versão 1", in this order, each with date and time in Brasília time.
- **AC-9** · Given that list, when "Versão 1" is chosen, then `/patients/<id>/anamnesis/versions/1` shows its answers to read, with "Você está vendo a versão 1, substituída em <DD/MM/AAAA>." and the link "Ver versão atual", and no "Corrigir respostas".
- **AC-10** · Given an anamnesis never corrected, when its page is opened, then "Histórico" is not shown; given one not finished, the list of versions is empty.
- **AC-11** · Given a version that does not exist or a `number` that is not a whole number from 1 up, when it is read, then the API answers 404 "Versão não encontrada.", and the page shows it with the link "Ver versão atual".
- **AC-12** · Given any version, when PUT, PATCH or DELETE is called on its route, then the API answers 404 and the version does not change.

**Printing**

- **AC-13** · Given an anamnesis started, finished or a previous version, when "Imprimir ou salvar em PDF" is chosen, then the browser's print dialog opens, where it can also be saved as PDF; with answers typed and not saved, the button is disabled.
- **AC-14** · Given the printed page, then it has the title "Anamnese infantojuvenil", the patient's full name, date of birth and guardians (as in SPEC-009, AC-2), the psychologist's name and CRP, the status or the number and date of the version, and all the sections with the questions and answers ("Sem resposta" for the ones not answered); and it does not have the menu, the buttons or the history.
- **AC-15** · Given an incomplete anamnesis or a version that was replaced, when it is printed, then under the title it says "Incompleta" or "Versão 1, substituída em <DD/MM/AAAA>".
- **AC-16** · Given the dialog, when it opens, then the title of the document, which the browser suggests as the name of the PDF, is "Anamnese", without the patient's name.

**Errors and access**

- **AC-17** · Given a patient of another account, or an `id` that does not exist or is not valid, when any route of the table is called, then the API answers 404 "Paciente não encontrado."; another member of the same account gets the 403 of SPEC-009, AC-19; without a valid access token, 401 "Entre para continuar.".
- **AC-18** · Given a network failure or a 5xx answer, when a correction is sent, then what was typed is kept, with "Algo deu errado. Tente novamente em instantes."; when the history does not load, that message is shown in its place with "Tentar novamente", and the current anamnesis stays readable.
- **AC-19** · Given any request or error of these routes, then no log line or error answer carries an answer or the patient's name, and the answers have `Cache-Control: no-store`.

## Out of scope

- Filling in and finishing: SPEC-009.
- Highlighting what changed between two versions, restoring an old one, and a reason for each correction.
- A PDF made by the server, a digital signature and sending the document to the family or to another professional.
- Printing the whole record, with the progress notes: US-006 or later.

## Risks and questions

Proposed by the agent and kept by the owner at the approval (2026-12-16); none blocks AC-1:

- **No reason asked for a correction (AC-1):** the history keeps what changed and when. If the owner wants a reason, it becomes a field of the version.
- **PDF through the browser (AC-13):** "Salvar como PDF" of the print dialog avoids a new dependency and a file with clinical data generated on the server.
- The printed identification is the patient's current one, also for a previous version: only the answers are versioned.
- The file or paper leaves the system's protection; keeping it is the psychologist's responsibility.
- Depends on SPEC-009 being implemented first.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

API tests in `apps/api/test/anamnesis-versions.e2e-spec.ts` (e2e), screen tests in `apps/web/src/pages/records/AnamnesisVersions.test.tsx` (web) and rules in `packages/shared/src/anamnesis.test.ts` (shared).

| Criterion | Tests |
| --------- | ----- |
| AC-1 | e2e · AC-1; web · AC-1 (2) |
| AC-2 | e2e · AC-2 |
| AC-3 | e2e · AC-3; shared · AC-3 (2); web · AC-3 |
| AC-4 | e2e · AC-4; shared · AC-4; web · AC-4 |
| AC-5 | e2e · AC-5 (2); web · AC-5 (2) |
| AC-6 | e2e · AC-6 (2); web · AC-6 |
| AC-7 | web · AC-7 (4) |
| AC-8 | e2e · AC-8; web · AC-8 (2) |
| AC-9 | e2e · AC-9; web · AC-9 |
| AC-10 | e2e · AC-10; web · AC-10 |
| AC-11 | e2e · AC-11; web · AC-11 |
| AC-12 | e2e · AC-12 |
| AC-13 | web · AC-13 (4) |
| AC-14 | e2e · AC-14; web · AC-14 (3); `Dashboard.test.tsx` · SPEC-010 AC-14 |
| AC-15 | web · AC-15 (2) |
| AC-16 | web · AC-16 (2) |
| AC-17 | e2e · AC-17 (4); web · AC-17 |
| AC-18 | web · AC-18 (4) |
| AC-19 | e2e · AC-19 (2) |

Notes:

- The correction shows the ten sections in one page and saves once: each save is a version, so it does not save by section as the filling in does.
- The versions replaced are in the table `anamnesis_versions`; the current one stays in `anamneses`, which gained `version` and `corrected_at`.
- `GET` of the anamnesis and of a version also answer `psychologist` (name and CRP), for the paper (AC-14), and the first one `correctedAt`.
- The CPF is on the screen but not on the paper, whose identification is the one listed in AC-14.
- The tests do not load the styles: what goes to the paper was also checked in PDFs made by Edge, portrait and landscape, with invented data.
- The browser's back button, and a session ended in another tab (#56), lose the correction being typed, which may be of several sections, although the question of AC-7 says "nesta seção".
