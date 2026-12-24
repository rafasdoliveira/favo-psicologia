# SPEC-018 · See and update my account

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-24
- **Date:** 2026-12-24
- **User story:** US-011 (#133)
- **Issue:** #172
- **Type:** feat
- **Area:** `apps/api` (new `accounts` module and `auth`), `packages/shared` (`account`), `apps/web` (`/account`, menu)
- **Source:** US-011 (#133), from the owner's review of 2026-12-18; code of `apps/api` and `apps/web` (checked on 2026-12-24)
- **Related ADRs:** ADR-022, ADR-024, ADR-025

## Problem

What a psychologist types on sign-up (SPEC-001) cannot be seen or corrected afterwards: a name typed wrong stays in the menu and in the printed anamnesis, and the account keeps the name of the person even when the practice has another one. The password only changes by pretending to have forgotten it (SPEC-003), and the acceptance of the terms is recorded but never shown. The owner asked for this area in the review of 2026-12-18.

## Users

- **Psychologist with an account:** opens it now and then, on a computer or a phone, to check or correct her data or to change the password. Sees and changes only her own data and the account she is signed in to (ADR-022).
- **Platform admin:** does not use this area; the management of their own access is US-012 (#134).

## Contracts and integrations

These routes are created by this spec in `apps/api`; the types, schemas and messages go to `packages/shared`. They require the access token of who has an account (SPEC-002), and the user and the account are always the ones of the token. The rules of the name, of the CRP and of the password come from SPEC-001, and the e-mail about a changed password from SPEC-003 (AC-4).

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/account` | `name`, `email`, `crp`, `accountName`, `createdAt` (of the account), `termsAcceptedAt` and `termsVersion` |
| PUT | `/api/account` | Changes `name` and `accountName`; answers the same as the GET |
| PUT | `/api/account/password` | Changes the password with `currentPassword`, `password` and `confirmation`; answers 204 |

Web route: `/account`, titled "Minha conta", with the sections "Seus dados", "Senha" and "Termos aceitos".

What can be changed:

| Field on the screen | Changes here | Why |
| ------------------- | ------------ | --- |
| Nome completo (`name`) | Yes | From 3 to 200 characters, as on sign-up |
| Nome da conta (`accountName`) | Yes, by the owner of the account | From 3 to 200 characters. On sign-up it is a copy of the person's name; the hint says "Nome do seu consultório ou clínica." |
| CRP | No | Identifies the professional and is unique (SPEC-001, AC-9): corrected through the support |
| E-mail | No | Needs a new confirmation (out of scope of the story) |

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**See**

- **AC-1** · Given a signed-in psychologist, when she opens `/account`, then "Seus dados" shows her full name, the name of the account, the CRP as typed on sign-up, the e-mail and "Conta criada em" with the date as `dd/mm/aaaa` in Brasília time.
- **AC-2** · Given the same page, then the CRP and the e-mail are shown as text, not as fields, with "Para corrigir o CRP ou o e-mail, abra um chamado no suporte." and a link to `/support`.
- **AC-3** · Given a psychologist who accepted the terms on 2026-12-14 at 10:30 in Brasília, when she opens `/account`, then "Termos aceitos" shows "Você aceitou os Termos de Uso e a Política de Privacidade, versão 14/12/2026, em 14/12/2026 às 10:30." with links to `/terms` and `/privacy`.
- **AC-4** · Given a computer, when she chooses her name at the foot of the side menu, then `/account` opens; given a phone, where that menu is hidden, then the header has a button named "Minha conta", beside "Sair", that opens the same page.

**Change the data**

- **AC-5** · Given `/account`, when she changes her name to "Ana Souza Lima" and the name of the account to "Consultório Girassol" and saves, then the API stores both, the screen shows the toast "Dados atualizados.", and the side menu shows the new name without signing in again.
- **AC-6** · Given an account renamed to "Consultório Girassol", when the platform admin searches "girassol" in `/admin/accounts`, then the account is found, and a search by its old name does not find it by the name (SPEC-017, AC-5).
- **AC-7** · Given a name with fewer than 3 or more than 200 characters after the spaces around it are taken out, when it is sent, then the API answers 400 and changes nothing, and the screen shows under the field "Informe seu nome completo." or, for the account, "Informe o nome da conta, com 3 a 200 caracteres.", keeping what was typed.
- **AC-8** · Given an e-mail, a CRP, a user id or an account id sent in the body of the change, when it is applied, then they are ignored and stay as they were.
- **AC-9** · Given a member of an account who is not its owner, when she opens `/account`, then the name of the account is shown as text; and when she sends a different `accountName`, then the API answers 403 "Você não tem acesso a esta área." and changes nothing.

**Change the password**

- **AC-10** · Given the right current password and a new valid one typed twice, when she saves, then the password changes, the screen shows the toast "Senha alterada.", she stays signed in on this browser, the fields are emptied, and the next sign-in works only with the new password.
- **AC-11** · Given sessions of hers in other browsers, when the password changes, then all of them end, except the one that changed it, and every reset link still valid stops working (SPEC-003).
- **AC-12** · Given a password just changed, then the e-mail "Sua senha do Favo foi alterada" of SPEC-003 (AC-4) goes to her; a failure of the e-mail service does not undo the change nor change the answer.
- **AC-13** · Given a wrong current password, when it is sent, then the API answers 400 and changes nothing, and the screen shows "A senha atual está incorreta." under its field.
- **AC-14** · Given a new password outside the rule of SPEC-001 (AC-11), different in the two fields, or equal to the current one, when it is sent, then the API answers 400 and changes nothing, and the screen shows under the field the message of SPEC-003 (AC-8) or "A nova senha deve ser diferente da atual.".
- **AC-15** · Given 5 wrong current passwords of the same person within 15 minutes, when another change of password is sent, even with the right one, then the API answers 429 and the screen shows "Muitas tentativas. Tente novamente em 15 minutos."; the sign-in is not blocked by them.
- **AC-16** · Given the new password being typed, then its requirements are shown and marked as on sign-up, and any refusal of AC-13 to AC-15 empties the three password fields.

**Errors, access and edges**

- **AC-17** · Given a network failure or a 5xx answer, when the page loads, then it shows "Algo deu errado. Tente novamente em instantes." with "Tentar novamente"; when something is saved, then it shows the same message next to that form and keeps the names typed.
- **AC-18** · Given no valid access token, when any of these routes is called, then the API answers 401 "Entre para continuar."; given the token of a platform admin, then it answers 403 "Você não tem acesso a esta área.", and `/account` leads them to `/admin/accounts`.
- **AC-19** · Given two accounts, when one of them reads or changes its data, then nothing of the other is in the answer or changes.
- **AC-20** · Given any of these routes, when it answers or logs, then no answer carries a password or its hash, and no log line carries a password, a name, an e-mail or a CRP.
- **AC-21** · Given names typed and not saved, when she leaves the page through the menu, then the app asks before losing them, as in the other forms.
- **AC-22** · Given a screen of 360 px and an account name of 200 characters without spaces, when `/account` opens, then nothing goes past the side of the screen.

## Out of scope

- Changing the e-mail of sign-in, which needs a new confirmation, and correcting the CRP without the support.
- Closing the account and the data requests of the LGPD: they go with the retention policy (#98).
- Accepting a new version of the terms: it comes with their final texts (#100).
- Listing the signed-in devices and ending them one by one.
- Inviting other people to the account and managing their roles.
- The access of the platform admin: US-012 (#134).

## Risks and questions

- Decided by the owner on 2026-12-24: the CRP is not changed here (AC-2), because it identifies who signs the clinical record, and a free change would let someone take another person's CRP. No other criterion depends on it.
- Decided by the owner on 2026-12-24: changing the password keeps this browser signed in and ends the others (AC-11), because it is the usual reason to change a password, without the nuisance of signing in again.
- The support has no screen to correct a CRP or an e-mail: today it is done in the database, by who answers the ticket (blocks no AC).
- The anamnesis shows the current name of who filled it in, so a corrected name also appears in the records already written, including when printed. Accepted: it is the same person, identified by the same CRP (blocks no AC).
- After the change, an access token already issued to another browser works until it expires, at most 15 minutes (ADR-024); AC-11 is proven by the refresh being refused.
- The attempts of AC-15 are counted in the memory of the API, as the other limits (#103).

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `172-see-and-update-my-account`. Tests: `apps/api/test/account.e2e-spec.ts` (e2e), `packages/shared/src/account.test.ts` (schema) and `apps/web/src/pages/account/AccountPage.test.tsx` (web).

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | e2e · AC-1; web · AC-1 | ✅ |
| AC-2 | web · AC-2 | ✅ |
| AC-3 | e2e · AC-3; web · AC-3 | ✅ |
| AC-4 | web · AC-4 (2) | ✅ 👁 |
| AC-5 | e2e · AC-5; schema · AC-5; web · AC-5 | ✅ |
| AC-6 | e2e · AC-6 (2) | ✅ |
| AC-7 | e2e · AC-7; schema · AC-7 (6); web · AC-7 | ✅ |
| AC-8 | e2e · AC-8; schema · AC-8 | ✅ |
| AC-9 | e2e · AC-9 (2); web · AC-9 (2) | ✅ |
| AC-10 | e2e · AC-10 (3); schema · AC-10; web · AC-10 | ✅ |
| AC-11 | e2e · AC-11 (3) | ✅ |
| AC-12 | e2e · AC-12 (2) | ✅ |
| AC-13 | e2e · AC-13 (2); schema · AC-13; web · AC-13 | ✅ |
| AC-14 | e2e · AC-14 (4); schema · AC-14 (3); web · AC-14 (3) | ✅ |
| AC-15 | e2e · AC-15 (3); web · AC-15 | ✅ |
| AC-16 | web · AC-16 (3) | ✅ |
| AC-17 | web · AC-17 (6) | ✅ |
| AC-18 | e2e · AC-18 (4); web · AC-18 | ✅ |
| AC-19 | e2e · AC-19 (2) | ✅ |
| AC-20 | e2e · AC-20 | ✅ |
| AC-21 | web · AC-21 (2) | ✅ |
| AC-22 | none automated (jsdom has no layout) | 👁 |

- **AC-22 and AC-4, checked by eye** in WebKit at 360 and 1024 px, with names of 200 characters without spaces: nothing goes past the side.
- `GET` and `PUT /api/account` also answer `role` (`owner` or `member`), which the page needs to show the name of the account as text (AC-9); the table of routes above did not have it.
- Two changes of password at the same moment: only the first is applied, and the other gets the answer of AC-13.
- A sign-in with the old password that was already on its way when the password changed would open a session after the others had ended (AC-11). `SessionService.signIn` now locks the user and checks that the password is still the same before creating the session, which covers the reset of SPEC-003 too.
- The names are saved together: with the page open in two places, the last one saved stands.
