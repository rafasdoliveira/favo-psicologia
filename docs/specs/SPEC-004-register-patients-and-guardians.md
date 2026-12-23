# SPEC-004 · Register patients and their guardians

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-14
- **Date:** 2026-12-14
- **User story:** US-002 (#12)
- **Issue:** #34
- **Type:** feat
- **Area:** `apps/api` (new `patients` module), `packages/shared` (patient schemas), `apps/web` (patient list, record and form)
- **Source:** US-002 (#12); conversation with the owner on 2026-12-14 (required phone, optional social name)
- **Related ADRs:** ADR-022, ADR-023

## Problem

In the prototype `psycho` a patient was only the name typed in each appointment: two patients with the same name merged into one, and renaming one broke the link with their history. Most patients are children and adolescents, and the prototype kept their guardians only as free text inside the anamnesis. The psychologist needs one record per person, with the guardians, that she finds quickly and that only she can see.

## Users

- **Psychologist with an account:** registers and updates her patients, several times a week, mostly on a computer and sometimes on a phone. Sees only the patients of her own account (ADR-022).
- **Platform admin:** never sees patients (ADR-023). The role does not exist yet (US-008), so for now the rule is proven through another account.

## Contracts and integrations

The routes below are created by this spec in `apps/api`. They require the access token (SPEC-002), and the account is always the one of the token, never one sent by the client. The schemas and messages go to `packages/shared`.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/patients?search=<text>&status=active\|all&page=<n>&size=<n>` | Patients of the account, sorted by the name shown; `page` starts at 1 and `size` is the number per page, from 1 to 100 (10 when absent, #125); the answer carries the total |
| POST | `/api/patients` | Registers a patient with their guardians |
| GET | `/api/patients/:id` | The record of one patient, with the guardians |
| PUT | `/api/patients/:id` | Replaces the data and the guardians of a patient |
| PATCH | `/api/patients/:id/status` | Marks a patient as inactive or active again (`{ "active": false }`) |

Web routes, all behind the sign-in: `/patients` (list; the sidebar's "Pacientes" leads here), `/patients/new`, `/patients/:id` and `/patients/:id/edit`.

**Fields of the patient**

| Field (screen) | Rule | Message when it fails |
| -------------- | ---- | --------------------- |
| Nome completo | Required, 3 to 200 characters after trimming | "Informe o nome completo." |
| Nome social | Optional, up to 200 characters | — |
| Data de nascimento | Required; not after today and not more than 120 years ago | "Informe a data de nascimento." / "Informe uma data de nascimento válida." |
| Telefone | Required for patients of 18 or more, optional for the underage; 10 or 11 digits with the area code (DDD), symbols ignored | "Informe um telefone com DDD." |
| E-mail | Optional; a valid address, normalized as in SPEC-001 | "Informe um e-mail válido." |
| CPF | Optional; 11 digits with valid check digits, symbols ignored; unique among the patients of the account, active or not | "Informe um CPF válido." / "Já existe um paciente com este CPF." |

**Fields of each guardian** (up to 4 per patient)

| Field (screen) | Rule | Message when it fails |
| -------------- | ---- | --------------------- |
| Nome | Required, 3 to 200 characters | "Informe o nome do responsável." |
| Parentesco | Required, 2 to 50 characters (e.g. "Mãe", "Avô") | "Informe o parentesco." |
| Telefone | Required, the rule of the patient's phone | "Informe um telefone com DDD." |
| E-mail | Optional, the rule of the patient's e-mail | "Informe um e-mail válido." |

A patient is **underage** when, on the day the record is saved, in `America/Sao_Paulo`, they are not yet 18. The **name shown** is the social name when there is one, otherwise the full name.

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**Main path**

- **AC-1** · Given a signed-in psychologist on `/patients/new`, when she fills in a patient of 18 or more with valid data and sends it, then the API answers `201` with the patient's `id`, the patient is stored in her account as active, and the web app opens `/patients/<id>` showing "Paciente cadastrado.".
- **AC-2** · Given an underage patient on `/patients/new`, when she fills in the patient and at least one guardian with valid data and sends it, then the patient is stored with the guardians in the order typed, and the record on `/patients/<id>` shows each guardian's name, relationship and phone.
- **AC-3** · Given a patient with a social name, when the list or the record is shown, then the name shown is the social name, and the record also shows the full name under the label "Nome civil".
- **AC-4** · Given her active patients, when she opens `/patients`, then the list shows each one's name shown, age in years and phone (for an underage patient without a phone, the first guardian's name and phone), sorted by the name shown from A to Z ignoring accents and case, and each item opens `/patients/<id>`.
- **AC-5** · Given her patients, when she types in "Buscar paciente", then the list keeps only the patients whose full name, or whose social name, has every word typed, in any order, ignoring accents and case ("joao" finds "João", "silva jose" finds "José da Silva"), and never some words in one name and some in the other; with no match it shows "Nenhum paciente encontrado para "<texto>"."
- **AC-6** · Given a patient, when she changes any data or guardian on `/patients/<id>/edit` and saves it, then the API answers `200`, the patient keeps the same `id` and registration date, and the record shows the new data with "Dados do paciente atualizados.".
- **AC-7** · Given an active patient, when she chooses "Marcar como inativo" on the record and confirms "Marcar <nome mostrado> como inativo? O cadastro continua guardado e você pode reativá-lo depois.", then the patient leaves the default list, nothing of theirs is deleted, and the record shows the label "Inativo", the message "Paciente marcado como inativo." and the button "Reativar".
- **AC-8** · Given an inactive patient, when she turns on "Mostrar inativos" on `/patients`, then the list also shows the inactive patients, each with the label "Inativo".
- **AC-9** · Given an inactive patient, when she chooses "Reativar" on the record, then the patient returns to the default list and the record shows "Paciente reativado.".

**Errors and edges**

- **AC-10** · Given any field outside the rules of the tables above, when the form is sent, then nothing is saved, the API answers `400` with `{ message: "Confira os campos destacados.", fields }`, and the screen shows each message under its field, keeping what was typed.
- **AC-11** · Given an underage patient with no guardian, when the form is sent, then nothing is saved, the API answers `400`, and the screen shows "Cadastre ao menos um responsável para paciente menor de 18 anos." above the guardians.
- **AC-12** · Given a CPF already used by another patient of her account, active or inactive, when the form is sent, then nothing is saved, the API answers `409`, and the screen shows "Já existe um paciente com este CPF." under the CPF; the same CPF in another psychologist's account is accepted.
- **AC-13** · Given two patients with the same full name, when both are registered, then they are two records with different `id`s, both in the list, and editing one does not change the other.
- **AC-14** · Given a patient of another psychologist's account, or an `id` that does not exist or is not a valid id, when she reads, edits or changes the status of it through any route of the table, then the API answers `404` with "Paciente não encontrado." without changing anything, and `/patients/<id>` shows that message with the link "Voltar para pacientes"; the list and the search never include another account's patient.
- **AC-15** · Given a request with an account or user id in the body, when it registers or edits a patient, then that id is ignored and the patient stays in the account of the access token.
- **AC-16** · Given a request without a valid access token, when it reaches any route of the table, then the API answers `401` (SPEC-002), and the web app opens `/sign-in?next=/patients` (or the page asked for).
- **AC-17** · Given an account with no patients, when she opens `/patients`, then the screen shows "Você ainda não cadastrou pacientes." and the button "Cadastrar paciente", which opens `/patients/new`.
- **AC-18** · Given more patients matching the list or the search than the page size, when the page loads, then the first ones are shown, as many as "Itens por página" says (10, 20 or 50; 10 at first), with the count and the pages at the foot, which open the others in the same order; changing "Itens por página" opens the first page (#125; it was "Mostrar mais", with 25, 50 or 100, until then).
- **AC-19** · Given a `size` that is not a whole number from 1 to 100, or a `page` that is not a whole number of at least 1, when the list is requested, then the API answers `400` with "Confira os campos destacados." and the field `size` or `page` with "Informe um tamanho de página de 1 a 100." or "Informe uma página válida."; a page past the last answers `200` with no patients and the total.
- **AC-20** · Given a patient whose 18th birthday is today in `America/Sao_Paulo`, when the form is sent without a guardian, then the patient is saved as of age (AC-1); one who turns 18 tomorrow needs a guardian (AC-11), whatever the time of day in UTC.
- **AC-21** · Given the API cannot be reached or answers an unexpected error, when the form is sent, then the screen shows "Algo deu errado. Tente novamente em instantes." and keeps what was typed.
- **AC-22** · Given any of these routes, when it answers with an error or logs, then no error message or log line carries a patient's or guardian's name, CPF, phone, e-mail or date of birth.

## Out of scope

- Appointments, finances, anamnesis and progress notes of the patient: US-003 to US-006. The record's sections for them come with those specs.
- Deleting a patient: the record is only marked inactive (clinical record retention, CFP); a deletion on the patient's request (LGPD) waits for the retention policy.
- Address, school and other data the anamnesis already asks for.
- Importing patients from a spreadsheet or from the prototype, and merging duplicates.
- The patient or the guardian accessing the system.
- Sharing a patient between psychologists of one clinic (ADR-022, members): every patient belongs to one account and is seen by its owner.
- The platform admin's screens (US-008).

## Risks and questions

- Decided by the owner on 2026-12-14: the phone is required (the guardian's covers an underage patient) and the e-mail is optional; the patient has an optional social name, shown in place of the full name (AC-1, AC-3, AC-10); the list takes the page size (`size`), 50 when absent, 10 since #125 (AC-18, AC-19).
- Decided by the owner on 2026-12-23 (#151): when the account has only inactive patients, `/patients` says "Nenhum paciente ativo. Marque "Mostrar inativos" para ver os demais."; the text of AC-17 is only for an account without patients.
- Decided by the owner on 2026-12-23 (#161): the search looks for every word typed, in any order; until then it looked for the text in one piece (AC-5).
- Proposed by the author and accepted with the approval on 2026-12-14, which also kept the 22 criteria in one spec: up to 4 guardians; the relationship is free text; the guardian has no CPF field yet (it comes with receipts, US-004, if needed) (AC-2).
- A patient who turns 18 keeps their guardians; a phone becomes required only on the next edit (AC-10). Whether a patient under 18 may be registered with their own phone only (an emancipated adolescent) is left to the owner; today a guardian is required (AC-11).
- CPF, phone and date of birth are personal data and the guardians are third parties: they follow the LGPD rules of `AGENTS.md` (AC-22). The legal basis for keeping the guardian's data (art. 7 and art. 14 of the LGPD for minors) goes into the privacy text before production.

## Implementation

Branch `34-register-patients-and-guardians` (#34).

| Criterion | Test | Status |
| --------- | ---- | ------ |
| AC-1 | `apps/api/test/patients.e2e-spec.ts` · AC-1; `packages/shared/src/patients.test.ts` · AC-1; `apps/web/src/pages/patients/PatientFormPage.test.tsx` · AC-1 (the message as a toast, #89) | ✅ |
| AC-2 | `patients.e2e-spec.ts` · AC-2; `patients.test.ts` · AC-2; `PatientFormPage.test.tsx` · AC-2; `PatientRecordPage.test.tsx` · AC-2 | ✅ |
| AC-3 | `patients.e2e-spec.ts` · AC-3; `PatientRecordPage.test.tsx` · AC-3 | ✅ |
| AC-4 | `patients.e2e-spec.ts` · AC-4 (2); `patients.test.ts` · AC-4; `apps/web/src/pages/patients/PatientsPage.test.tsx` · AC-4 (2) | ✅ |
| AC-5 | `patients.e2e-spec.ts` · AC-5 (14 searches, with `%` and `_` and one across the two names); `patients.test.ts` · AC-5; `PatientsPage.test.tsx` · AC-5 (2) | ✅ |
| AC-6 | `patients.e2e-spec.ts` · AC-6 (2, one with four edits at once); `PatientFormPage.test.tsx` · AC-6 (the message as a toast, #89) | ✅ |
| AC-7 | `patients.e2e-spec.ts` · AC-7 (2); `PatientRecordPage.test.tsx` · AC-7 (2) | ✅ |
| AC-8 | `patients.e2e-spec.ts` · AC-8; `PatientsPage.test.tsx` · AC-8 | ✅ |
| AC-9 | `patients.e2e-spec.ts` · AC-9 (2); `PatientRecordPage.test.tsx` · AC-9 | ✅ |
| AC-10 | `patients.e2e-spec.ts` · AC-10; `patients.test.ts` · AC-10 (fields, guardians, the 120-year limit, the social name); `PatientFormPage.test.tsx` · AC-10 (4) | ✅ |
| AC-11 | `patients.e2e-spec.ts` · AC-11; `patients.test.ts` · AC-11; `PatientFormPage.test.tsx` · AC-11 | ✅ |
| AC-12 | `patients.e2e-spec.ts` · AC-12 (3); `apps/api/src/patients/patients.service.spec.ts` · AC-12 (2); `PatientFormPage.test.tsx` · AC-12 | ✅ |
| AC-13 | `patients.e2e-spec.ts` · AC-13 (2) | ✅ |
| AC-14 | `patients.e2e-spec.ts` · AC-14 (the three routes on another account's patient, on a nonexistent and on an invalid id, and the list); `PatientRecordPage.test.tsx` · AC-14 | ✅ |
| AC-15 | `patients.e2e-spec.ts` · AC-15 (2); `patients.test.ts` · AC-15 | ✅ |
| AC-16 | `patients.e2e-spec.ts` · AC-16 (5 routes); `apps/web/src/App.test.tsx` · AC-16 | ✅ |
| AC-17 | `PatientsPage.test.tsx` · AC-17, #151 (5) | ✅ |
| AC-18 | `patients.e2e-spec.ts` · AC-18; `patients.test.ts` · AC-18; `PatientsPage.test.tsx` · AC-18 (2) | ✅ |
| AC-19 | `patients.e2e-spec.ts` · AC-19 (3); `patients.test.ts` · AC-19 | ✅ |
| AC-20 | `patients.test.ts` · AC-20 (3, one on the 18th birthday after midnight UTC) | ✅ |
| AC-21 | `PatientFormPage.test.tsx` · AC-21 (API and network failure) | ✅ |
| AC-22 | `patients.e2e-spec.ts` · AC-22 (4 refused attempts) | ✅ |

Notes:

- The search and the order use the columns `name_key` and `sort_key`, kept without accents and in lowercase by the API, so no PostgreSQL extension is needed. `name_key` holds the full name and `sort_key` the name shown (the social one, if any); every word of a search has to be in the same one (#161).
- An edit locks the patient's row before replacing the guardians, so two edits at once save one after the other; only the CPF index answers 409 "Já existe um paciente com este CPF.".
- The `fields` of a nested input are keyed by the path with dots (`guardians.0.phone`), as shown under each guardian's field.
- `page` goes up to 1,000,000, a limit not in the spec, so the offset sent to the database stays small.
- The screens live in the prototype's dashboard, under `/patients`, `/patients/new`, `/patients/:id` and `/patients/:id/edit`; the prototype's patients tab, which identified the patient by the name text, was removed with its shortcut to the anamnesis (back with US-005).
- Manual check on 2026-12-14, with the built API and the Vite dev server: register a minor with a guardian, search, deactivate and the empty default list worked through the `/api` proxy, and the API log carried no personal data. The screens were checked by their tests, not in a browser.
