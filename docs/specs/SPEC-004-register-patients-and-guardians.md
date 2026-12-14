# SPEC-004 · Register patients and their guardians

- **Status:** approved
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
| GET | `/api/patients?search=<text>&status=active\|all&page=<n>&size=<n>` | Patients of the account, sorted by the name shown; `page` starts at 1 and `size` is the number per page, from 1 to 100 (50 when absent); the answer carries the total |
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
- **AC-5** · Given her patients, when she types in "Buscar paciente", then the list keeps only the patients whose full name or social name contains the text, ignoring accents and case ("joao" finds "João"); with no match it shows "Nenhum paciente encontrado para "<texto>"."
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
- **AC-18** · Given more patients matching the list or the search than the page size, when the page loads, then the first ones are shown, as many as "Pacientes por página" says (25, 50 or 100; 50 at first), with the button "Mostrar mais", which adds the next ones in the same order; changing "Pacientes por página" reloads the list from the first patient.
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

- Decided by the owner on 2026-12-14: the phone is required (the guardian's covers an underage patient) and the e-mail is optional; the patient has an optional social name, shown in place of the full name (AC-1, AC-3, AC-10); the list takes the page size (`size`), 50 when absent (AC-18, AC-19).
- Proposed by the author and accepted with the approval on 2026-12-14, which also kept the 22 criteria in one spec: up to 4 guardians; the relationship is free text; the guardian has no CPF field yet (it comes with receipts, US-004, if needed) (AC-2).
- A patient who turns 18 keeps their guardians; a phone becomes required only on the next edit (AC-10). Whether a patient under 18 may be registered with their own phone only (an emancipated adolescent) is left to the owner; today a guardian is required (AC-11).
- CPF, phone and date of birth are personal data and the guardians are third parties: they follow the LGPD rules of `AGENTS.md` (AC-22). The legal basis for keeping the guardian's data (art. 7 and art. 14 of the LGPD for minors) goes into the privacy text before production.
