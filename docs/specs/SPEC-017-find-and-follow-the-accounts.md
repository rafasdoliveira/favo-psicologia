# SPEC-017 · Find the accounts and follow their use as the platform admin

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-18
- **Date:** 2026-12-18
- **User story:** US-009 (#117)
- **Issue:** #119
- **Type:** feat
- **Area:** `apps/api` (`platform-admin`), `packages/shared` (`platform-admin`), `apps/web` (`/admin/accounts`)
- **Source:** US-009 (#117), asked by the owner on 2026-12-18; code of `apps/api` and `apps/web` (checked on 2026-12-18)
- **Related ADRs:** ADR-023, ADR-026 (proposed), ADR-027

## Problem

The platform admin finds an account only by paging through all of them, newest first, 20 at a time (SPEC-014, AC-5 and AC-6), and sees nothing about how each account uses Favo: the use is known only summed over the platform (SPEC-016). With about twenty accounts in the test database, the owner already could not find one without paging, nor tell which accounts stopped using the platform.

## Users

- **Platform admin:** one or a few people, on a computer, now and then; sometimes on the phone, to check an account. Has no account of their own and never sees patient data (ADR-023).

## Contracts and integrations

Changes the route of SPEC-014; the deactivation and the reactivation (`PUT /api/platform-admin/accounts/:id/active`) stay as they are, and answer the account with the same fields as the list.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/platform-admin/accounts?page=<n>&size=<n>&search=<text>&status=<active\|deactivated>&from=<YYYY-MM-DD>&to=<YYYY-MM-DD>` | The accounts that match every filter given, newest first, with the total of those that match. Each one: `id`, `name`, `email` of its owner, `createdAt`, `active`, `patients`, `lastAccessAt` and `appointmentsThisMonth` |

- `patients`: how many patients the account has, active or not.
- `lastAccessAt`: the last time a session of the account was used (sign-in or refresh), or `null` when it was never used.
- `appointmentsThisMonth`: the appointments of the account in the current month in Brasília that already started and are not cancelled (the rule of SPEC-016, AC-3).

Counting by account is allowed by ADR-027. Web route: `/admin/accounts`, with the filters and the page in its query (`?search=&status=&from=&to=&page=`).

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**The table**

- **AC-1** · Given accounts, when `/admin/accounts` opens, then they are in a table, newest first, with the columns "Conta", "E-mail", "Criada em", "Situação" and "Último acesso", and in each row the name, the e-mail of the owner, the date "DD/MM/AAAA" in Brasília time, "Ativa" or "Desativada", the date of the last access "DD/MM/AAAA" in Brasília time (or "Nunca") and the button "Desativar" or "Reativar" of SPEC-014 (AC-7, AC-9).
- **AC-2** · Given the table, then it also has the columns "Pacientes" and "Atendimentos no mês", after "Situação": given an account with 4 patients, one of them inactive, and in the current month 3 appointments that started, 1 cancelled and 2 that did not start yet, its row shows "4" and "3".
- **AC-3** · Given an account whose last session was used at 23:30 of 31/12 in Brasília, then "Último acesso" shows "31/12/AAAA"; given an account none of whose users ever signed in, it shows "Nunca".
- **AC-4** · Given the answer of the API for an account, then it has only the fields of "Contracts and integrations": no name, birth date, contact or any other attribute of a patient, and no type, fee or note of an appointment (ADR-023, ADR-027), with `Cache-Control: no-store`. For the two counts, this replaces "nor a number of them" of SPEC-014, AC-14.

**The filters**

- **AC-5** · Given the field "Buscar por nome ou e-mail", when "lima" is typed, then the table shows only the accounts whose name or e-mail of the owner contains it, ignoring upper and lower case and accents ("Luíza" is found by "luiza"); `%` and `_` are searched as text.
- **AC-6** · Given the filter "Situação", with "Todas", "Ativas" and "Desativadas", when "Desativadas" is chosen, then the table shows only the deactivated accounts.
- **AC-7** · Given the fields "Criada de" and "até", when 01/03/2026 and 31/03/2026 are given, then the table shows only the accounts created from 00:00 of 01/03 to 23:59 of 31/03 in Brasília; either date may be left blank, leaving that side open.
- **AC-8** · Given several filters, when they are combined, then the table shows only the accounts that match all of them, the total and the pages count only those, and the filters and the page are in the address, so a reload keeps them.
- **AC-9** · Given filters that match no account, then the table gives way to "Nenhuma conta encontrada com esses filtros." and the button "Limpar filtros", which shows every account again; given no account at all, it still shows "Nenhuma conta ainda." (SPEC-014, AC-6).
- **AC-10** · Given a change of any filter, then the list goes back to its first page; given a `page` past the end of the filtered list, the last one is shown (SPEC-014, AC-6).

**Errors and edges**

- **AC-11** · Given "Criada de" after "até", then the API answers 400 "A data inicial deve ser antes da final." and the screen shows it next to the dates, keeping the table it had; given a date that is not valid, the API answers 400 "Informe uma data válida."; a `status` other than `active` or `deactivated`, 400 "Escolha uma situação válida."; a search over 200 characters, 400 "Informe uma busca de até 200 caracteres.".
- **AC-12** · Given a screen narrower than 1024 px, then each account is a card with the same data and the same button, in the order of the columns, and at 360 px nothing scrolls sideways; from 1024 px it is a table.
- **AC-13** · Given a deactivation or a reactivation from the table, then the row changes in place with the message of SPEC-014 (AC-7, AC-9) and keeps its counts; given filters that no longer match the account (for example "Ativas" after "Desativar"), the row stays until the list is read again.
- **AC-14** · Given a psychologist, when the route is called with any filter, then it answers 403 "Você não tem acesso a esta área."; given no valid access token, 401 "Entre para continuar." (SPEC-014, AC-11 and AC-13).
- **AC-15** · Given no connection, a network failure or a 5xx answer, when the filtered accounts do not load, then "Algo deu errado. Tente novamente em instantes." is shown with "Tentar novamente", and the filters keep what was chosen (SPEC-014, AC-16).

## Out of scope

- Sorting by a column: the newest first stays.
- Exporting the table, and opening a page of an account.
- Seeing the patients, the appointments or any other content of an account (ADR-023).
- Searching by CRP or filtering by "e-mail não confirmado": not asked for now.

## Risks and questions

- **The counts by account (AC-2, AC-4):** decided on 2026-12-18: the owner accepted ADR-027.
- **The terms of use and the privacy policy:** must say that the operator sees these counts (ADR-027, consequences), with the policy that comes before production.
- **Accents in the search (AC-5):** accounts have no search key as patients do (SPEC-004, AC-5); the implementation chooses how to store or compute it, without changing the criterion.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `119-find-and-follow-the-accounts`. Tests: `apps/api/test/platform-admin-accounts.e2e-spec.ts` (e2e, "finding and following the accounts"), `packages/shared/src/platform-admin.test.ts` (schema) and `apps/web/src/pages/admin/AccountsPage.test.tsx` (web, "finding and following the accounts"), besides the ones named in the table.

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | web · AC-1 (2) | ✅ |
| AC-2 | e2e · AC-2 (2); web · AC-2 | ✅ |
| AC-3 | e2e · AC-3 (2); web · AC-3 (2) | ✅ |
| AC-4 | e2e · AC-4; SPEC-014 e2e · AC-14 (2), with the new fields | ✅ |
| AC-5 | e2e · AC-5 (5); schema · AC-5; web · AC-5 | ✅ |
| AC-6 | e2e · AC-6; schema · AC-6 (3); web · AC-6 | ✅ |
| AC-7 | e2e · AC-7 (2); schema · AC-7 (3); web · AC-7 (2) | ✅ |
| AC-8 | e2e · AC-8; web · AC-8 (2) | ✅ |
| AC-9 | web · AC-9 (3); SPEC-014 web · AC-6 "without accounts" | ✅ |
| AC-10 | web · AC-10; the page past the end of SPEC-014 (web · AC-6) | ✅ |
| AC-11 | e2e · AC-11 (4); schema · AC-11 (4); web · AC-11 (6) | ✅ |
| AC-12 | web · AC-12; SPEC-014 web · AC-5 | ✅ 👁 |
| AC-13 | e2e · AC-13; web · AC-13 | ✅ |
| AC-14 | e2e · AC-14 (2) | ✅ |
| AC-15 | web · AC-15 (2) | ✅ |

- **AC-12, checked by eye:** at 360 px the cards do not scroll sideways (screenshots of 360, 768, 1024 and 1440 px). At 1024 px, beside the open menu, the 8 columns do not all fit: the table scrolls inside its surface, never the page.
- The search by name uses `accounts.search_key`, written by the sign-up; the migration fills it for the accounts that already existed, with the accented letters of Portuguese. The e-mail of the owner is searched as it is, ignoring case.
- After a deactivation or a reactivation, the lists are marked stale and read again only when opened again or when the window gets the focus back (AC-13); a list already on its way is asked for again, as before.
