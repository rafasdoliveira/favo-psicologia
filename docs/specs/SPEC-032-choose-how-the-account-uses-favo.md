# SPEC-032 · Choose how the account uses Favo

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-020 (#190)
- **Issue:** #200
- **Type:** feat
- **Area:** `apps/api` (`auth`, `accounts`, the guard of the routes), `packages/shared` (`auth`, `session`, `account`), `apps/web` (sign-up, `/account`, menus, `/home`)
- **Source:** US-020 (#190); prototype in Figma, approved by the owner on 2026-12-30 (sign-up, "Minha conta" and "Só aluga salas", with their phone versions); code of `apps/api` and `apps/web` (checked on 2026-12-30)
- **Related ADRs:** ADR-022, ADR-023, ADR-024
- **Changes earlier specs:** the CRP is no longer required of who only sublets rooms (SPEC-001, AC-2 and AC-11); `/sign-up` starts with a choice (SPEC-001, AC-1); "Minha conta" gets a section (SPEC-018); the menus depend on the account (SPEC-020 and SPEC-021)

## Problem

Every account of Favo is of a psychologist with a CRP who sees patients. Who only sublets rooms and is not a psychologist cannot create one, and a psychologist who also sublets has nowhere to say so. Without this difference the app cannot tell who may see the management of rooms, nor keep who never sees patients away from the areas of the record.

## Users

- **Visitor:** creates an account, once, on the computer or the phone.
- **Psychologist who sees patients**, with or without rooms to sublet.
- **Who only sublets rooms:** a person or a company, not always a psychologist. Has no schedule of patients nor clinical records.
- **Platform admin:** has no account and no features (ADR-023).

## Contracts and integrations

What an account can do is a set of features (ADR-022). Two exist, and an account always has at least one:

| Feature (code) | On the screen | What it opens |
| -------------- | ------------- | ------------- |
| `seesPatients` | "Atendo pacientes" | Schedule, patients, clinical records, finances and, with SPEC-035, the room search |
| `subletsRooms` | "Alugo salas para outros profissionais" | The management of the rooms, from SPEC-033 on |

| Method | Path | Use |
| ------ | ---- | --- |
| POST | `/api/auth/sign-up` | SPEC-001, now with `features` (`{ seesPatients, subletsRooms }`) and either `crp` or `document` |
| GET | `/api/auth/me`, and the answers of the sign-in and of the refresh | `user.account` also carries `features` |
| GET | `/api/account` | SPEC-018, also with `features` and `document`; `crp` may be null |
| PUT | `/api/account/features` | Changes the features: `{ seesPatients, subletsRooms, crp? }`; answers the same as the GET |

Data stored: `accounts` gets the two features and `document` (the CPF or CNPJ of who sublets without a CRP, personal data, stored without symbols). `users.crp` may now be empty for someone who is not a platform admin. The accounts that exist become `seesPatients` only. `docs/privacy/data-map.md` is updated with the table.

**Fields**

| Field (screen) | Rule | Message when it fails |
| -------------- | ---- | --------------------- |
| CRP (`crp`) | Required when `seesPatients`; the rule of SPEC-001 | "Informe o CRP no formato 00/000000." |
| CPF ou CNPJ (`document`) | Required on sign-up without `seesPatients`; a CPF or a CNPJ with valid check digits, with or without symbols. The CNPJ may have letters, as the ones issued since 2026 | "Informe um CPF ou CNPJ válido." |
| Features | At least one | "Escolha ao menos uma opção." |

The menus. An item enters when its page exists: the ones of SPEC-033 to SPEC-035 come with those specs.

| Who | Side menu (computer) | Bottom menu (phone) | "Mais" (phone) |
| --- | -------------------- | ------------------- | -------------- |
| Sees patients | Início, Agenda, Pacientes, Financeiro, Salas (SPEC-035) | Início, Agenda, Pacientes, Financeiro, Mais | Salas, Suporte, Minha conta, Sair |
| Sees patients and sublets | The same, then Clínica (SPEC-033) | The same | Salas, Clínica, Suporte, Minha conta, Sair |
| Only sublets | Início, Ocupação (SPEC-034), Salas (SPEC-033), Locatários (SPEC-033), Pedidos (SPEC-035), Recebimentos (SPEC-034) | Início, Ocupação, Salas, Pedidos, Mais | Locatários, Recebimentos, Suporte, Minha conta, Sair |

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**Sign-up**

- **AC-1** · Given a visitor, when `/sign-up` opens, then it asks "Como você vai usar o Favo?" with three choices and "Você pode mudar depois, em Minha conta.", and nothing about a price:
  - "Atendo pacientes": "Agenda, prontuário, documentos e financeiro. Também encontra salas para alugar.";
  - "Atendo pacientes e alugo salas": "Tudo do anterior, mais a gestão das suas salas.";
  - "Só alugo salas": "Ocupação, locatários e recebimentos. Sem agenda clínica nem prontuário.".
- **AC-2** · Given "Atendo pacientes", when it is chosen, then the form of SPEC-001 opens, and the account created has only `seesPatients`; with "Atendo pacientes e alugo salas", it has both features.
- **AC-3** · Given "Só alugo salas", when it is chosen, then the form has "CPF ou CNPJ" in place of "CRP", with the hint "Quem só aluga salas não precisa de CRP."; when it is sent with a valid document, then the API answers 201 as in SPEC-001 (AC-1), and the account has only `subletsRooms`, the document stored without symbols, and a user without a CRP.
- **AC-4** · Given the form open, when she goes back, then the three choices are shown again; when the page is reloaded, then the form of the same choice opens again.
- **AC-5** · Given a CPF or CNPJ with wrong check digits, with all digits equal or empty, when the form of "Só alugo salas" is sent, then the API answers 400, nothing is created, and "Informe um CPF ou CNPJ válido." appears under the field, keeping what was typed except the password.
- **AC-6** · Given the CNPJ "12.ABC.345/01DE-35", which has letters, when it is sent, then it is accepted and stored as "12ABC34501DE35"; the same with small letters is stored the same way.
- **AC-7** · Given a sign-up with no feature, or with `seesPatients` and no CRP, when it is sent to the API, then it answers 400 with "Escolha ao menos uma opção." or "Informe o CRP no formato 00/000000." and creates nothing.
- **AC-8** · Given a document that another account already has, when the sign-up is sent, then it is accepted, and no answer says that the document is registered.

**Menus and first page**

- **AC-9** · Given a person of each line of the table of menus, when any page opens on the computer and on the phone, then each menu shows only the items of that line whose pages exist, in that order.
- **AC-10** · Given an account that only sublets, when the person signs in, or opens `/`, then `/home` opens, titled "Bom dia, Espaço Ipê" with the name of the account (the greeting of SPEC-021, AC-1) and "Quarta, 30 de dezembro de 2026", and shows nothing of patients.
- **AC-11** · Given an account that only sublets, then the foot of the side menu shows the name of the account, and "Mais", on the phone, shows it with "Só aluga salas".

**Change in "Minha conta"**

- **AC-12** · Given the owner of the account in `/account`, then "Como você usa o Favo", with "Define o que aparece no menu.", shows "Atendo pacientes" and "Alugo salas para outros profissionais" marked as the account has them, "Desligar esconde do menu, mas não apaga nada." and "Salvar".
- **AC-13** · Given an account with only `seesPatients`, when "Alugo salas para outros profissionais" is marked and saved, then the toast "Dados atualizados." is shown and the menu changes without signing in again.
- **AC-14** · Given an account with both and patients registered, when "Atendo pacientes" is turned off and saved, then the menu becomes the one of who only sublets and no patient, appointment or record is changed or deleted; when it is turned on again, then everything is there as before.
- **AC-15** · Given both turned off, when it is saved, then the API answers 400, "Escolha ao menos uma opção." is shown under the options, and nothing changes.
- **AC-16** · Given a person without a CRP who marks "Atendo pacientes", then a field "CRP" appears, required; when it is saved with a valid one, then the CRP is stored and the feature is turned on; with one already registered, then the API answers 409 with the message of SPEC-001 (AC-9) and changes nothing.
- **AC-17** · Given a person who already has a CRP, when a `crp` is sent to `PUT /api/account/features`, then it is ignored: the CRP is only corrected through the support (SPEC-018, AC-2).
- **AC-18** · Given a person without a CRP, when `/account` opens, then "Seus dados" shows "CPF ou CNPJ", with its symbols, in place of "CRP", as text, and "Para corrigir o CPF, o CNPJ ou o e-mail, abra um chamado no Suporte.".
- **AC-19** · Given a member of the account who is not its owner, when `/account` opens, then the section of AC-12 is not shown; when the change is sent, then the API answers 403 "Você não tem acesso a esta área." and changes nothing.

**Access**

- **AC-20** · Given an account without `seesPatients`, when any route of `/api/patients`, `/api/appointments`, `/api/billing`, of the clinical record or `/api/home` is called, then the API answers 403 "Você não tem acesso a esta área." and changes nothing, even with a token issued before the feature was turned off.
- **AC-21** · Given the same account, when `/schedule`, `/patients` or `/finances` is opened by the address, then `/home` opens in its place.
- **AC-22** · Given any of the two features, then `/support` and `/account` work the same.
- **AC-23** · Given the token of a platform admin, when `PUT /api/account/features` is called, then the API answers 403 "Você não tem acesso a esta área."; without a valid token, 401 "Entre para continuar.".
- **AC-24** · Given two accounts, when one changes its features, then the other keeps its own.
- **AC-25** · Given any of these routes, then no log line carries a CPF, a CNPJ or a CRP, and the document is only in the answer of `/api/account` to the account itself: the platform admin does not see it.

**Failure and edges**

- **AC-26** · Given a network failure or a 5xx answer when saving the features, then "Algo deu errado. Tente novamente em instantes." is shown next to them, and what was marked is kept.
- **AC-27** · Given a screen of 360 px and an account name of 200 characters without spaces, when `/sign-up`, `/home`, `/more` and `/account` open, then nothing goes past the side of the screen.

## Out of scope

- The places, rooms, renters and rentals, with their pages and menu items: SPEC-033 to SPEC-036.
- Prices, plans, limits or trial periods by profile: none is defined, and the choice of the profile says nothing about a price.
- The section "Dados fiscais" of "Minha conta" itself (SPEC-029): it is only shown to who sees patients.
- Showing to the platform admin what each account uses, and the registration data of the accounts (US-013).
- Correcting a CRP, a CPF or a CNPJ without the support.
- Checking the CPF or the CNPJ with the Receita Federal.

## Risks and questions

- The owner ordered the development of the approved prototype without stops (2026-12-30), so this spec is implemented while it is in review: its approval comes with the pull request that brings it (blocks no AC).
- Who only sublets may be a company: the approved screen asks for "CPF ou CNPJ". The person who signs in still gives the full name.
- Decided here, for the owner to confirm: the document is not unique (AC-8), because it proves nothing about who types it, and refusing it would tell that someone is a customer. The CRP goes on being unique.
- Decided here: turning off "Atendo pacientes" also closes the routes of the API (AC-20), not only the menu; the records are read again by turning it on. The appointments already scheduled stay as they are, hidden. The reminders of SPEC-031 stop going out while it is off, since nobody would see the answers, and go on when it is turned on again.
- Between this spec and SPEC-034, `/home` of who only sublets has just the greeting. The four specs go to production together (nothing is in production yet).
- `users_psychologist_complete`, a check of the database, requires a CRP of every user who is not a platform admin: it has to stop requiring it, and the rule passes to the service (AC-7 and AC-16).
- The CNPJ with letters follows the rule of the Receita Federal in force since July 2026; the implementer confirms the calculation of the check digits in its documentation (AC-6).

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

---

## Implementation

Tests: features = `apps/api/test/account-features.e2e-spec.ts`; reminders = `apps/api/test/reminders.e2e-spec.ts`; sign-up = `apps/web/src/pages/SignUpPage.test.tsx`; profiles = `apps/web/src/pages/AccountProfiles.test.tsx`; account = `apps/web/src/pages/account/AccountPage.test.tsx`; document = `packages/shared/src/tax-document.test.ts`; schema = `packages/shared/src/auth.test.ts`.

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | sign-up · AC-1 | ✅ |
| AC-2 | features · AC-2; sign-up · AC-2 | ✅ |
| AC-3 | features, sign-up and schema · AC-3 | ✅ |
| AC-4 | sign-up · AC-4 | ✅ |
| AC-5 | features, sign-up and document · AC-5 | ✅ |
| AC-6 | features and document · AC-6 | ✅ |
| AC-7 | features and schema · AC-7 | ✅ |
| AC-8 | features · AC-8 | ✅ |
| AC-9 | features and profiles · AC-9 | ✅ |
| AC-10 | profiles · AC-10 | ✅ |
| AC-11 | profiles · AC-11 | ✅ |
| AC-12 | account · AC-12 | ✅ |
| AC-13 | features and account · AC-13 | ✅ |
| AC-14 | features and account · AC-14 | ✅ |
| AC-15 | features and account · AC-15 | ✅ |
| AC-16 | features and account · AC-16 | ✅ |
| AC-17 | features · AC-17 | ✅ |
| AC-18 | features, account and document · AC-18 | ✅ |
| AC-19 | features and account · AC-19 | ✅ |
| AC-20 | features · AC-20; reminders · SPEC-032 | ✅ |
| AC-21 | profiles · AC-21 | ✅ |
| AC-22 | features · AC-22 | ✅ |
| AC-23 | features · AC-23 | ✅ |
| AC-24 | features · AC-24 | ✅ |
| AC-25 | features · AC-25 | ✅ |
| AC-26 | account · AC-26 | ✅ |
| AC-27 | By hand, in the browser at 1440, 390 and 360 px, with an account name of 200 characters without spaces | ✅ |

Decided while implementing:

- The choice of the sign-up is in the address (`/sign-up?profile=rooms`), so a reload keeps it and the back button of the browser returns to the three choices.
- A route of an account needs `seesPatients` unless it says otherwise: a new route of the clinical area is closed to who only sublets even if someone forgets to say it.
- Going back to choose again keeps what was typed, except the password.
- Turning "Atendo pacientes" off with something typed in "Dados fiscais" asks first, since that section goes away. What was read of the patients also leaves the memory of the browser.
- Who turned "Atendo pacientes" off keeps the CRP, and "Seus dados" goes on showing it.
