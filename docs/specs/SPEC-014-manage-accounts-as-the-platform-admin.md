# SPEC-014 · Sign in as the platform admin and manage the accounts

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-17
- **Date:** 2026-12-17
- **User story:** US-008 (#18)
- **Issue:** #78
- **Type:** feat
- **Area:** `apps/api` (`auth`, new `platform-admin` module), `packages/shared`, `apps/web` (pages under `/admin`, menu; removal of the prototype's admin screens)
- **Source:** US-008 (#18); code of `apps/api` and `apps/web` (checked on 2026-12-17)
- **Related ADRs:** ADR-022, ADR-023, ADR-024

## Problem

Whoever runs the platform cannot get in as its admin: the role does not exist. Nobody can see who has an account or stop one that should not be used, although the sign-in already refuses a deactivated account (SPEC-002, AC-13). The prototype's admin screens are still in the code and were made to show the patients and anamneses of every psychologist, against ADR-023.

## Users

- **Platform admin:** one or a few people, on a computer, now and then. Has no account of their own, so there is no patient, schedule or record that is theirs. Someone who is also a psychologist has another sign-in, with another e-mail.
- **Psychologist:** only notices this when her account is deactivated or reactivated.

## Contracts and integrations

The sign-in, the refresh, the sign-out and "Esqueci minha senha" are the ones of SPEC-002 and SPEC-003. For a platform admin, the user they answer has `platformAdmin: true` and `account: null`; for everyone else, `platformAdmin: false` and the account as today.

The routes below are created by this spec. They require the access token of a platform admin.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/platform-admin/accounts?page=<n>&size=<n>` | Every account: `id`, name, e-mail of its owner, creation date and whether it is active; `page` and `size` as in SPEC-004; the answer carries the total number |
| PUT | `/api/platform-admin/accounts/:id/active` | `{ active }`: deactivates or reactivates the account and answers it as it is now |

**Creating an admin:** directly in the database, by who has access to it; no screen, route or command does it. The statements to create an admin and to take the access away are documented in `docs/`. The admin is created without a password, and creates it through "Esqueci minha senha".

Web routes: `/admin/accounts`, and `/admin`, which leads to it.

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**Getting in**

- **AC-1** · Given a platform admin with a password, when they sign in, then `/admin/accounts` opens, and the menu has "Contas", the way to sign out and none of the items of a psychologist.
- **AC-2** · Given a platform admin inserted in the database with name and e-mail, without account, CRP or password, when they ask for a link in "Esqueci minha senha", then the link of SPEC-003 (AC-2, AC-3) creates the password and confirms the e-mail, and the sign-in works; before that, no password signs them in (SPEC-002, AC-10).
- **AC-3** · Given the database, when a user is inserted with an e-mail that is already in use, or one who is not a platform admin is inserted without CRP, password or acceptance of the terms, then the database refuses it.
- **AC-4** · Given a platform admin, when they are deactivated in the database, then the sign-in answers as for a deactivated user (SPEC-002, AC-13), the refresh ends their sessions (SPEC-002, AC-14), and the routes of `/api/platform-admin` answer at once 401 "Entre para continuar." to the access token they already had.

**Accounts**

- **AC-5** · Given accounts, when `/admin/accounts` opens, then they are listed from the newest to the oldest, each with name, e-mail, "Criada em DD/MM/AAAA" in Brasília time, and "Ativa" or "Desativada".
- **AC-6** · Given more than 10 accounts, when `/admin/accounts` opens, then it shows 10 (or 20 or 50, as chosen; #125, it was 20 until then) and how to go to the next and previous ones; a `page` past the end shows the last one. Given none, it shows "Nenhuma conta ainda.".
- **AC-7** · Given an active account, when the admin chooses "Desativar", then the screen asks "Desativar a conta de {name}? Quem usa esta conta não conseguirá mais entrar. Nada do que foi registrado é apagado.", with "Desativar" and "Cancelar"; only with "Desativar" the account becomes "Desativada", with "Conta desativada.".
- **AC-8** · Given a deactivated account, then its open sessions ended, its users cannot sign in (SPEC-002, AC-13) nor refresh (SPEC-002, AC-14), and everything it has stored stays as it was; an access token issued before works for at most 15 minutes (ADR-024).
- **AC-9** · Given a deactivated account, when the admin chooses "Reativar", then it becomes "Ativa", with "Conta reativada.", and its users sign in again and find everything as it was.
- **AC-10** · Given an account already in the state asked for, when the request is sent again, then the API answers 200 with the account as it is; given an `id` that does not exist or is not valid, it answers 404 "Conta não encontrada."; given an `active` that is not true or false, 400; and nothing changes.

**Access**

- **AC-11** · Given a psychologist, when any route of `/api/platform-admin` is called with her token, then the API answers 403 "Você não tem acesso a esta área." and does nothing; when she opens `/admin` or a path under it, the web app takes her to `/schedule`.
- **AC-12** · Given a platform admin, even one who was given an account by mistake in the database, when any route of patients, appointments, billing, anamnesis, progress notes or `/api/support-tickets` is called with their token, then the API answers 403 "Você não tem acesso a esta área."; when they open one of those pages, or sign in with a `next` that leads to one, the web app takes them to `/admin/accounts`.
- **AC-13** · Given no valid access token, when any route of `/api/platform-admin` is called, then the API answers 401 "Entre para continuar.".
- **AC-14** · Given the answers of `/api/platform-admin/accounts`, then each account has only the fields of the contract above: no CRP, patient, appointment or amount, nor a number of them; and the answers have `Cache-Control: no-store`.
- **AC-15** · Given the web app after this spec, then the prototype's screens "Todos os atendimentos", "Pacientes", "Anamneses", "Usuários" and "Suporte" of the admin, and the code that only they used, no longer exist.

**Errors**

- **AC-16** · Given no connection, a network failure or a 5xx answer, when the accounts do not load, then "Algo deu errado. Tente novamente em instantes." is shown with "Tentar novamente"; when a deactivation or reactivation fails, that message is shown and the account keeps the state it had.
- **AC-17** · Given a deactivation or a reactivation, then the log says what was done, with the ids of the account and of the admin, and no name or e-mail.

## Out of scope

- Answering and closing the support tickets: SPEC-015 of this story. The usage numbers: SPEC-016 of this story.
- Searching and filtering the accounts, and a page with the details of one.
- Creating an account for someone, editing its data or deleting it: accounts are self-created (US-001).
- Warning the psychologist by e-mail that her account was deactivated, and the reason for it.
- Deactivating a single user of an account: each account has one person until clinics exist (Phase 2).
- Entering an account as its user (ADR-023), and two-factor authentication for the admin, which the owner decided not to have (2026-12-17).

## Risks and questions

Confirmed by the owner at the approval (2026-12-17); none blocks AC-1:

- **The admin has no account (AC-1, AC-12):** it follows ADR-022 ("outside any account") and makes the access to patients impossible by construction. Its cost: an owner who also sees patients needs a second e-mail.
- **The admin is created in the database (AC-2 to AC-4):** decided by the owner, in place of the command the agent had proposed. A screen for it would be one more way to become an admin.
- A deactivated person has no channel to ask why (SPEC-002, risks), and keeps no access to the records, which CFP rules say must be kept. How she gets them goes with the retention policy, before production.
- The admin's sign-in reaches every account and is protected by the password only, by the owner's decision: whoever gets the password can deactivate accounts and read the tickets, though never patient data.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Tests: `apps/api/test/platform-admin-accounts.e2e-spec.ts` (e2e) and `apps/web/src/pages/admin/AccountsPage.test.tsx` (web), besides the ones named in the table.

| Criterion | Tests |
| --------- | ----- |
| AC-1 | e2e · AC-1 (3); `App.test.tsx`, `Dashboard.test.tsx` · SPEC-014 AC-1 |
| AC-2 | e2e · AC-2 (4) |
| AC-3 | e2e · AC-3 (6) |
| AC-4 | e2e · AC-4 (4) |
| AC-5 | e2e · AC-5; web · AC-5 |
| AC-6 | e2e · AC-6 (2); web · AC-6 (4) |
| AC-7 | web · AC-7 (4) |
| AC-8 | e2e · AC-8 (6) |
| AC-9 | e2e · AC-9 (2); web · AC-9 (2) |
| AC-10 | e2e · AC-10 (8) |
| AC-11 | e2e · AC-11 (2); `Dashboard.test.tsx` · SPEC-014 AC-11 (2) |
| AC-12 | e2e · AC-12 (3, one of them on every route of the app); `Dashboard.test.tsx` · SPEC-014 AC-12 (6); `AdminSignIn.test.tsx` · SPEC-014 AC-12 (3) |
| AC-13 | e2e · AC-13 (4) |
| AC-14 | e2e · AC-14 (2) |
| AC-15 | No test: checked in the code, with the type check |
| AC-16 | web · AC-16 (5) |
| AC-17 | e2e · AC-17 (2) |

Notes:

- The statements to create an admin and take the access away are in `docs/platform-admin.md`; the e2e tests run them as they are written there.
- A route without `@For()` is only for who has an account, so a new one never opens to the platform admin by omission.
- The data table, the dialogs, the select and the dropdown menu of the prototype, with their four dependencies, were used only by the removed screens and left with them.
