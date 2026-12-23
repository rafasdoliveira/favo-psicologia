# SPEC-013 · Open and follow support tickets

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-17
- **Date:** 2026-12-16
- **User story:** US-007 (#17)
- **Issue:** #70
- **Type:** feat
- **Area:** `apps/api` (new `support` module), `packages/shared` (schemas, messages and types), `apps/web` (pages under `/support`, replacing the prototype's support screen)
- **Source:** US-007 (#17); screens of the prototype `psycho` still in `apps/web` (checked on 2026-12-16)
- **Related ADRs:** ADR-022, ADR-023

## Problem

A psychologist with a problem or a question about the system has nowhere to ask from inside it: the "Suporte" screen came from the prototype and calls routes that do not exist. In the prototype a ticket had a single answer, so whoever needed to add something had to open another one and tell everything again.

## Users

- **Psychologist with an account:** opens a ticket now and then, on a computer or phone, and comes back to read the answer.
- **Platform admin:** answers and closes the tickets, in US-008. The role does not exist yet, so until then the answers are only made by the tests, directly in the database. The admin never sees clinical data (ADR-023), which is why the screens warn against writing it.

## Contracts and integrations

The routes under `/api/support-tickets` are created by this spec in `apps/api`. They require the access token (SPEC-002); the account and the user are always the ones of the token.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/support-tickets?page=<n>&size=<n>` | Her tickets: `id`, subject, status, and the date and time of the opening and of the last message; `page` and `size` as in SPEC-004; the answer carries the total number |
| POST | `/api/support-tickets` | `{ id, subject, message }`: opens a ticket; `id` is a UUID made by the screen |
| GET | `/api/support-tickets/:id` | One ticket with all its messages, the oldest first; each has the text, the date and time, and who wrote it: `user` or `platform` |
| POST | `/api/support-tickets/:id/replies` | `{ message }`: replies to an answered ticket and answers it as it is now |

**Status**

| Status | Screen | Meaning |
| ------ | ------ | ------- |
| `open` | Aberto | Waiting for the platform |
| `answered` | Respondido | The platform answered; she can reply |
| `closed` | Fechado | Finished by the platform; it can only be read |

**Fields**

| Field (screen) | Rule | Message when it fails |
| -------------- | ---- | --------------------- |
| Assunto | Required, up to 120 characters | "Informe o assunto." / "Use até 120 caracteres." |
| Mensagem, Sua resposta | Required, up to 5,000 characters, line breaks kept | "Escreva a mensagem." / "Use até 5.000 caracteres." |

Web routes, behind the sign-in: `/support`, `/support/new` and `/support/:id`. "Suporte" in the menu leads to `/support`.

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**Opening**

- **AC-1** · Given the form `/support/new`, when she fills in subject and message and chooses "Enviar chamado", then the API stores the ticket with the status `open` and answers 201, and `/support/<id>` opens with the subject, "Aberto", the message and "Chamado enviado.".
- **AC-2** · Given the form of a new ticket or of a reply, when it is shown, then "Não inclua nomes nem dados de pacientes: a equipe da plataforma lê esta mensagem." is above the message.
- **AC-3** · Given a field against its rule, when the ticket or the reply is sent, then the API answers 400 with `{ message: "Confira os campos destacados.", fields }` and stores nothing, and the screen shows the message under the field and keeps what was typed.
- **AC-4** · Given a ticket already stored, when the same `id` is sent again by the same person with the same subject and message, then the API answers 200 with that ticket and creates no other; with different content, or by someone else, it answers 409 "Este chamado já foi enviado. Copie o que digitou e recarregue a página." and nothing changes.

**Following**

- **AC-5** · Given several tickets, when `/support` opens, then they are listed from the most recent last message to the oldest, each with subject, status ("Aberto", "Respondido" or "Fechado") and "Última mensagem em DD/MM/AAAA às HH:MM" in Brasília time, linking to the ticket.
- **AC-6** · Given more than 10 tickets, when `/support` opens, then it shows 10 (or 20 or 50, as chosen; #125, it was 20 until then) and how to go to the next and previous ones; a `page` past the end shows the last one.
- **AC-7** · Given no ticket, when `/support` opens, then it shows "Nenhum chamado ainda." and the link "Abrir chamado".
- **AC-8** · Given a ticket with messages of both sides, when it is opened, then every message is shown, the oldest first, with "Você" or "Equipe da plataforma", the date and time in Brasília time and the whole text with the line breaks.
- **AC-9** · Given an answered ticket, when she writes in "Sua resposta" and chooses "Enviar resposta", then the API stores the message, the status becomes `open` and it answers 201, and the screen shows the new message, "Aberto" and "Resposta enviada.".
- **AC-10** · Given an open ticket, when its page opens, then there is no reply form and it shows "Aguardando a resposta da equipe."; given a closed one, it shows "Este chamado foi encerrado. Se precisar, abra outro." with the link "Abrir chamado".
- **AC-11** · Given a ticket that is open or closed, when a reply is sent, then the API answers 409 "Este chamado não aceita resposta agora. Copie o que digitou e recarregue a página." and stores nothing, and the screen keeps what was typed; of two replies sent at the same time, only one is stored.

**Errors and access**

- **AC-12** · Given text typed and not sent, in a new ticket or a reply, when she leaves by a link or the menu, then it asks "Sair sem enviar? O texto digitado será perdido.", with "Sair sem enviar" and "Continuar escrevendo"; when she closes or reloads the tab, the browser asks for confirmation.
- **AC-13** · Given no connection, a network failure or a 5xx answer when sending, then what was typed is kept, with "Algo deu errado. Tente novamente em instantes."; when the list or the ticket does not load, that message is shown with "Tentar novamente".
- **AC-14** · Given a ticket of another account, of another member of the same account, or an `id` that does not exist or is not valid, when it is read or replied to, then the API answers 404 "Chamado não encontrado." and stores nothing, and the page shows that message with the link "Ver chamados".
- **AC-15** · Given tickets of other people, of her account or not, when the list is read, then neither they nor their number are in the answer.
- **AC-16** · Given no valid access token, when any of these routes is called, then the API answers 401 "Entre para continuar.".
- **AC-17** · Given any request or error of these routes, then no log line or error answer carries the subject or the text of a message, and the answers have `Cache-Control: no-store`.

## Out of scope

- Answering and closing tickets, and the list of every ticket: US-008. The prototype's admin screen stays as it is until then, out of reach.
- Warning by e-mail that the ticket was answered, or a mark of unread in the menu.
- Attachments, categories and priority.
- Adding a message to a ticket that still waits for the platform, and editing, deleting, closing or reopening a ticket by the psychologist.
- A support channel for who cannot sign in (SPEC-001 and SPEC-002, risks).

## Risks and questions

Proposed by the agent and confirmed by the owner at the approval (2026-12-17); none blocks AC-1:

- **A ticket belongs to the person, not to the account (AC-14, AC-15):** the story says "my own tickets". Today each account has one person, so nothing changes until clinics have several.
- **A reply is only accepted after an answer (AC-9 to AC-11):** it is what the story asks. The alternative is to accept messages while the ticket is open, for who forgot something.
- **A closed ticket does not reopen (AC-10):** she opens another one.
- Until US-008 nobody can answer from the system, so this spec should not reach production before it.
- The warning of AC-2 does not stop patient data from being written. What is done with a ticket that has them, and for how long tickets are kept, goes with the retention policy, before production.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Tests: `packages/shared/src/support.test.ts` (shared), `apps/api/test/support-tickets.e2e-spec.ts` (e2e) and `apps/web/src/pages/support/Support.test.tsx` (web).

| Criterion | Tests |
| --------- | ----- |
| AC-1 | shared · AC-1; e2e · AC-1; web · AC-1 (2) |
| AC-2 | web · AC-2 (2) |
| AC-3 | shared · AC-3 (10); e2e · AC-3 (2); web · AC-3 (2) |
| AC-4 | e2e · AC-4 (5); web · AC-4 |
| AC-5 | e2e · AC-5; web · AC-5 (2) |
| AC-6 | e2e · AC-6; web · AC-6 (3) |
| AC-7 | web · AC-7 |
| AC-8 | e2e · AC-8; web · AC-8 |
| AC-9 | e2e · AC-9; web · AC-9 (2) |
| AC-10 | web · AC-10 (2) |
| AC-11 | e2e · AC-11 (3); web · AC-11 |
| AC-12 | web · AC-12 (4), and SPEC-013 AC-12 of `Dashboard.test.tsx` (menu) |
| AC-13 | web · AC-13 (5) |
| AC-14 | e2e · AC-14 (8); web · AC-14 |
| AC-15 | e2e · AC-15 (2) |
| AC-16 | e2e · AC-16 (4) |
| AC-17 | e2e · AC-17 (6) |

Notes:

- The tickets are in `support_tickets` and every message, the first included, in `support_messages`, with who wrote it (`user` or `platform`). US-008 answers by adding a `platform` message and changing the status to `answered`.
- A reply whose answer was lost in a network failure may have been stored: sending it again answers the 409 of AC-11, and the ticket shows it after a reload.
- The ticket is not read again while its page is open, so an answer that arrives meanwhile does not take away what is being typed.
- The 401 of AC-16 goes out before the route sets `Cache-Control: no-store`, as in the other routes; it carries nothing of a ticket.
