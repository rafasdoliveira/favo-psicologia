# SPEC-014 · Sign in as the platform admin and manage the accounts

- **Status:** draft
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-17
- **User story:** US-008 (#18)
- **Issue:** —
- **Type:** feat
- **Area:** `apps/api` (`auth`, new `platform-admin` module, a command), `packages/shared`, `apps/web` (pages under `/admin`, menu; removal of the prototype's admin screens)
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

**Command**, run by who has access to the server and its database; no screen or route creates an admin:

| Command | Use |
| ------- | --- |
| `pnpm --filter @favo/api platform-admin add <e-mail> <name>` | Creates a platform admin without a password, who creates it through "Esqueci minha senha" |
| `pnpm --filter @favo/api platform-admin remove <e-mail>` | Deactivates the admin's sign-in and ends their sessions |

Web routes: `/admin/accounts`, and `/admin`, which leads to it.

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**Getting in**

- **AC-1** · Given a platform admin with a password, when they sign in, then `/admin/accounts` opens, and the menu has "Contas", the way to sign out and none of the items of a psychologist.
- **AC-2** · Given an e-mail without a user, when the command `add` runs, then a platform admin is created with no account, no CRP and no password, and the command says to open "Esqueci minha senha"; the link of SPEC-003 (AC-2, AC-3) creates the password and confirms the e-mail, and the sign-in works.
- **AC-3** · Given an e-mail that already has a user, unless it is of an admin removed by AC-4, when `add` runs, then nothing is created or changed and the command ends with an error saying that the e-mail is already in use.
- **AC-4** · Given a platform admin, when `remove` runs, then their sessions end, the sign-in answers as for a deactivated user (SPEC-002, AC-13), and the routes of `/api/platform-admin` answer at once 401 "Entre para continuar." to the access token they already had; given an e-mail that is not of a platform admin, nothing changes and the command ends with an error. Given a removed admin, when `add` runs with that e-mail, then they sign in again with the password they had.

**Accounts**

- **AC-5** · Given accounts, when `/admin/accounts` opens, then they are listed from the newest to the oldest, each with name, e-mail, "Criada em DD/MM/AAAA" in Brasília time, and "Ativa" or "Desativada".
- **AC-6** · Given more than 20 accounts, when `/admin/accounts` opens, then it shows 20 and how to go to the next and previous ones; a `page` past the end shows the last one. Given none, it shows "Nenhuma conta ainda.".
- **AC-7** · Given an active account, when the admin chooses "Desativar", then the screen asks "Desativar a conta de {name}? Quem usa esta conta não conseguirá mais entrar. Nada do que foi registrado é apagado.", with "Desativar" and "Cancelar"; only with "Desativar" the account becomes "Desativada", with "Conta desativada.".
- **AC-8** · Given a deactivated account, then its open sessions ended, its users cannot sign in (SPEC-002, AC-13) nor refresh (SPEC-002, AC-14), and everything it has stored stays as it was; an access token issued before works for at most 15 minutes (ADR-024).
- **AC-9** · Given a deactivated account, when the admin chooses "Reativar", then it becomes "Ativa", with "Conta reativada.", and its users sign in again and find everything as it was.
- **AC-10** · Given an account already in the state asked for, when the request is sent again, then the API answers 200 with the account as it is; given an `id` that does not exist or is not valid, it answers 404 "Conta não encontrada."; given an `active` that is not true or false, 400; and nothing changes.

**Access**

- **AC-11** · Given a psychologist, when any route of `/api/platform-admin` is called with her token, then the API answers 403 "Você não tem acesso a esta área." and does nothing; when she opens `/admin` or a path under it, the web app takes her to `/schedule`.
- **AC-12** · Given a platform admin, when any route of patients, appointments, billing, anamnesis, progress notes or `/api/support-tickets` is called with their token, then the API answers 403 "Você não tem acesso a esta área."; when they open one of those pages, or sign in with a `next` that leads to one, the web app takes them to `/admin/accounts`.
- **AC-13** · Given no valid access token, when any route of `/api/platform-admin` is called, then the API answers 401 "Entre para continuar.".
- **AC-14** · Given the answers of `/api/platform-admin/accounts`, then each account has only the fields of the contract above: no CRP, patient, appointment or amount, nor a number of them; and the answers have `Cache-Control: no-store`.
- **AC-15** · Given the web app after this spec, then the prototype's screens "Todos os atendimentos", "Pacientes", "Anamneses", "Usuários" and "Suporte" of the admin, and the code that only they used, no longer exist.

**Errors**

- **AC-16** · Given no connection, a network failure or a 5xx answer, when the accounts do not load, then "Algo deu errado. Tente novamente em instantes." is shown with "Tentar novamente"; when a deactivation or reactivation fails, that message is shown and the account keeps the state it had.
- **AC-17** · Given a deactivation, a reactivation or a run of the command, then the log says what was done, with the ids of the account or user and of the admin, when there is one, and no name or e-mail.

## Out of scope

- Answering and closing the support tickets: SPEC-015 of this story. The usage numbers: SPEC-016 of this story.
- Searching and filtering the accounts, and a page with the details of one.
- Creating an account for someone, editing its data or deleting it: accounts are self-created (US-001).
- Warning the psychologist by e-mail that her account was deactivated, and the reason for it.
- Deactivating a single user of an account: each account has one person until clinics exist (Phase 2).
- Entering an account as its user (ADR-023), and two-factor authentication for the admin.

## Risks and questions

Proposed by the agent, to be confirmed at the approval; none blocks AC-1:

- **The admin has no account (AC-1, AC-12):** it follows ADR-022 ("outside any account") and makes the access to patients impossible by construction. Its cost: an owner who also sees patients needs a second e-mail.
- **The first admin comes from a command on the server (AC-2 to AC-4):** a screen for it would be one more way to become an admin. Where the command runs in production goes with the deploy.
- A deactivated person has no channel to ask why (SPEC-002, risks), and keeps no access to the records, which CFP rules say must be kept. How she gets them goes with the retention policy, before production.
- The admin's sign-in reaches every account. Two-factor authentication is worth a decision before production.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`
