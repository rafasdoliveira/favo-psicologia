# SPEC-015 · Answer and close support tickets

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-17
- **Date:** 2026-12-17
- **User story:** US-008 (#18)
- **Issue:** #79
- **Type:** feat
- **Area:** `apps/api` (`platform-admin`), `packages/shared`, `apps/web` (pages under `/admin/tickets`)
- **Source:** US-008 (#18); code of `apps/api` and `apps/web` (checked on 2026-12-17)
- **Related ADRs:** ADR-022, ADR-023

## Problem

Psychologists already open support tickets (SPEC-013), but nobody can answer them from the system, so they wait forever. This is also why SPEC-013 cannot reach production alone.

## Users

- **Platform admin** (SPEC-014): reads and answers the tickets, on a computer, a few times a week. There may be more than one.
- **Psychologist:** sees the answer in `/support` (SPEC-013), which does not change.

## Contracts and integrations

Depends on SPEC-014 (the admin's sign-in and menu) and on the tickets of SPEC-013. The routes below are created by this spec and require the access token of a platform admin.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/platform-admin/tickets?status=<status>&page=<n>&size=<n>` | The tickets with that status: `id`, subject, status, name and e-mail of who opened it, and the date and time of the opening and of the last message; the answer carries the total number |
| GET | `/api/platform-admin/tickets/:id` | One ticket, with the fields above and all its messages, the oldest first, as in SPEC-013 |
| POST | `/api/platform-admin/tickets/:id/answers` | `{ message }`: answers an open ticket and answers it as it is now |
| POST | `/api/platform-admin/tickets/:id/close` | `{ lastMessageId }`: closes the ticket, when that is still its last message, and answers it as it is now |

The status and the rule of the message (required, up to 5,000 characters) are the ones of SPEC-013.

Web routes: `/admin/tickets` and `/admin/tickets/:id`. "Chamados" in the admin's menu leads to the first.

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**Finding**

- **AC-1** · Given tickets of several accounts, when `/admin/tickets` opens, then it shows the open ones, the one that has waited longest first, each with subject, name and e-mail of who opened it and "Última mensagem em DD/MM/AAAA às HH:MM" in Brasília time, linking to the ticket.
- **AC-2** · Given `/admin/tickets`, when the admin chooses "Respondidos" or "Fechados", then the tickets with that status are shown, the one with the most recent last message first; "Abertos" goes back to AC-1. The choice stays in the address, so a reload keeps it, and an unknown status in the address shows the open ones.
- **AC-3** · Given more than 10 tickets with the status chosen, then 10 are shown (or 20 or 50, as chosen; #125, it was 20 until then) and how to go to the next and previous ones; a `page` past the end shows the last one; changing the status goes back to the first page.
- **AC-4** · Given no ticket with the status chosen, then it shows "Nenhum chamado aberto.", "Nenhum chamado respondido." or "Nenhum chamado fechado.".

**Answering and closing**

- **AC-5** · Given a ticket, when it is opened, then it shows the subject, the status, the name and e-mail of who opened it and every message, the oldest first, with the name of that person or "Equipe da plataforma", the date and time in Brasília time and the whole text with the line breaks.
- **AC-6** · Given an open ticket, when the admin writes in "Resposta" and chooses "Enviar resposta", then the API stores the message as the platform's, the status becomes `answered` and it answers 201, and the screen shows the message, "Respondido" and "Resposta enviada."; the psychologist sees it in `/support/<id>` and can reply (SPEC-013, AC-9).
- **AC-7** · Given an answer empty or over the limit, when it is sent, then the API answers 400 and stores nothing, and the screen shows "Escreva a mensagem." or "Use até 5.000 caracteres." under the field and keeps what was typed.
- **AC-8** · Given a ticket that is answered or closed, then there is no answer form; when an answer is sent anyway, the API answers 409 "Este chamado não aceita resposta agora. Copie o que digitou e recarregue a página." and stores nothing, and the screen keeps what was typed; of two answers sent at the same time, only one is stored.
- **AC-9** · Given a ticket that is open or answered, when the admin chooses "Fechar chamado", then the screen asks "Fechar este chamado? Quem abriu não poderá mais responder nele.", with "Fechar chamado" and "Cancelar", and also "O texto digitado será perdido." when there is an answer typed and not sent; once confirmed, the status becomes `closed`, with "Chamado fechado.", and it can only be read, by both sides.
- **AC-10** · Given a message that arrived after the admin opened the ticket, so that `lastMessageId` is no longer the last one, when they close it, then the API answers 409 "Chegou uma mensagem nova neste chamado. Recarregue a página antes de fechar." and the ticket stays as it was; given a ticket already closed, it answers 200 with the ticket.

**Errors and access**

- **AC-11** · Given an answer typed and not sent, when the admin leaves by a link or the menu, then it asks "Sair sem enviar? O texto digitado será perdido.", as in SPEC-013 (AC-12); when they close or reload the tab, the browser asks for confirmation.
- **AC-12** · Given no connection, a network failure or a 5xx answer when answering or closing, then nothing typed is lost and "Algo deu errado. Tente novamente em instantes." is shown; when the list or the ticket does not load, that message is shown with "Tentar novamente".
- **AC-13** · Given an `id` that does not exist or is not valid, when any of these routes is called, then the API answers 404 "Chamado não encontrado.", and the page shows that message with the link "Ver chamados".
- **AC-14** · Given a psychologist, when any of these routes is called with her token, even for her own ticket, then the API answers 403 "Você não tem acesso a esta área." and does nothing; without a valid token, 401 "Entre para continuar.".
- **AC-15** · Given any request or error of these routes, then no log line or error answer carries the subject, the text of a message, the name or the e-mail, and the answers have `Cache-Control: no-store`, carrying of the person who opened the ticket only the name and the e-mail.

## Out of scope

- Opening, following and replying as the psychologist: SPEC-013. Accounts: SPEC-014. Usage numbers: SPEC-016.
- Warning by e-mail, of a new ticket or of an answer.
- Two answers in a row, editing or deleting a message, and reopening a closed ticket.
- Internal notes, assigning a ticket to an admin, saying which admin answered, and searching the tickets.

## Risks and questions

Proposed by the agent and confirmed by the owner at the approval (2026-12-17); none blocks AC-1:

- **One answer at a time (AC-8):** the platform answers once and waits for the psychologist, as she does for the platform (SPEC-013). It avoids the same answer stored twice; the cost is not being able to complete an answer already sent.
- **No e-mail when a ticket is opened:** the admin has to look at the list. If tickets are forgotten, a warning becomes its own story.
- A psychologist may write patient data in spite of the warning (SPEC-013, AC-2), and the admin would read it. What is done then goes with the retention policy, before production.

## Implementation

Branch `79-answer-and-close-support-tickets`. Tests: `apps/api/test/platform-admin-tickets.e2e-spec.ts` (e2e), `apps/api/src/platform-admin/tickets.service.spec.ts` (unit) and `apps/web/src/pages/admin/PlatformTickets.test.tsx` (web), besides the ones named in the table.

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | e2e · AC-1; web · AC-1 | ✅ |
| AC-2 | e2e · AC-2 (2); web · AC-2 (5) | ✅ |
| AC-3 | e2e · AC-3 (2); web · AC-3 (3) | ✅ |
| AC-4 | web · AC-4 | ✅ |
| AC-5 | e2e · AC-5; web · AC-5 | ✅ |
| AC-6 | e2e · AC-6 (2); web · AC-6 (2) | ✅ |
| AC-7 | e2e · AC-7 (2); web · AC-7 (3) | ✅ |
| AC-8 | e2e · AC-8 (3); web · AC-8 (3) | ✅ |
| AC-9 | e2e · AC-9 (3); web · AC-9 (5) | ✅ |
| AC-10 | e2e · AC-10 (2); unit · AC-10 (2); web · AC-10 | ✅ |
| AC-11 | web · AC-11 (2); `Dashboard.test.tsx` · SPEC-015 AC-11 | ✅ |
| AC-12 | web · AC-12 (8) | ✅ |
| AC-13 | e2e · AC-13 (6); web · AC-13 (2) | ✅ |
| AC-14 | e2e · AC-14 (8) | ✅ |
| AC-15 | e2e · AC-15 (6) | ✅ |

Notes:

- The API refuses with 400 a status that is not `open`, `answered` or `closed`; the screen never sends one, since it reads an unknown status in the address as the open ones (AC-2).
- The close is refused when the last message time changed since the ticket was read, so a message that arrives while it runs keeps the ticket open; the unit tests prove the two outcomes of that race.
- The admin's ticket shows the messages with `MessageItem`, shared with the psychologist's side (`apps/web/src/pages/support/parts.tsx`).
- The web client sent the support and platform admin requests to `VITE_API_URL` twice; they now use relative paths, as the other ones do.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`
