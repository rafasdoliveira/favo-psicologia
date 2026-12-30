# SPEC-024 · Follow support tickets as a history

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-017 (#189)
- **Issue:** #198
- **Type:** feat
- **Area:** `apps/api` (`support`, `platform-admin`, migration), `packages/shared` (`support`, `platform-admin`), `apps/web` (`/support`, `/admin/tickets`)
- **Source:** US-017 (#189); prototype in Figma, approved by the owner on 2026-12-30 (sections of the support and of the tickets of the platform, and their phone versions), and the owner's rules: a closed ticket never reopens, a new one can be linked to an old one by its code; code of `apps/api` and `apps/web` (checked on 2026-12-30)
- **Related ADRs:** ADR-022, ADR-023
- **Changes earlier specs:** listed in "What this replaces"

## Problem

Who opens a ticket cannot add what was forgotten while waiting, nor close it when it is solved, nor find an old one except by paging. When a problem comes back, the new ticket starts from zero, and the platform team does not know that there was another. A ticket has no name either side can say to the other.

## Users

- **Psychologist with an account:** opens a ticket now and then, on the computer or the phone, and comes back to read the answer. Sees only the tickets she opened (SPEC-013, AC-14).
- **Platform admin:** reads, answers and closes the tickets of every account, a few times a week. Never sees patient data (ADR-023), which is why the screens ask not to write it.

## Contracts and integrations

The routes of SPEC-013 and SPEC-015 stay, with their access rules, and one is created. It uses the drawer, the dialogs and the pages of a list of SPEC-022, which comes first.

| Method | Path | Change |
| ------ | ---- | ------ |
| GET | `/api/support-tickets?search=<text>&status=<status>&page=<n>&size=<n>` | Gains `search` and `status`, both optional |
| POST | `/api/support-tickets` | Accepts `linkedCode`, optional: the code of a closed ticket of hers |
| GET | `/api/support-tickets/:id` | Gains the fields below |
| POST | `/api/support-tickets/:id/replies` | `{ id, message }`: `id` is a UUID made by the screen, now required; accepted by an open ticket too |
| POST | `/api/support-tickets/:id/close` | **New.** `{ lastMessageId }`: closes her ticket, when that is still its last message, and answers it as it is now |
| GET | `/api/platform-admin/tickets?search=<text>&status=<status>&page=<n>&size=<n>` | Gains `search`; without `status` it lists all of them, no longer only the open ones |
| GET | `/api/platform-admin/tickets/:id` | Gains the fields below |
| POST | `/api/platform-admin/tickets/:id/answers` | `{ message, lastMessageId }`: `lastMessageId` is now required |
| POST | `/api/platform-admin/tickets/:id/close` | As today |

| New field | Where | What it is |
| --------- | ----- | ---------- |
| `code` | List and ticket | `CH-` and the number of the ticket, unique in the platform and never reused: `CH-1038` |
| `lastActivityAt` | List and ticket | The time of its last message or of its closing, whichever is later |
| `closedAt`, `closedBy` | List and ticket | When it was closed and by which side, `user` or `platform`; null while it is not closed. `closedAt` is also null in the ones closed before this spec |
| `linkedTo` | Ticket | `{ id, code, subject }` of the ticket it continues, or null |
| `continuedIn` | Ticket | The tickets that continue it, `{ id, code, subject }`, the oldest first |
| `accountName` | List and ticket, only for the platform admin | The name of the account of who opened it |

**Search:** up to 200 characters, ignoring the spaces around it, accents and case. A text that is a whole code (`CH-1038`, `ch-1038`) finds only that ticket; any other finds the ones whose subject contains it or whose number is it (`1038`), and, for the platform admin, whose account name contains it.

**Order:** the latest `lastActivityAt` first; for the platform admin with `status=open`, who has waited longest first, counted from the first message not answered yet.

Web routes: `/support`, `/support/new` (with `?linked=<code>`), `/support/:id`, `/admin/tickets` and `/admin/tickets/:id`; the search, the situation and the page of the list are in the address. "Computer" and "phone" are the ones of SPEC-020.

**What this replaces**

| Before | Now |
| ------ | --- |
| SPEC-013, AC-1, AC-2 and AC-8, and SPEC-015, AC-5: the pages of a ticket and of a new one, the warning and "Equipe da plataforma" | AC-6 to AC-9 and AC-17 |
| SPEC-013, AC-4: what makes a ticket sent again the same one | It also compares `linkedCode` (AC-20) |
| SPEC-013, AC-5 to AC-7, and SPEC-015, AC-1 to AC-4: the lists, their order, the tabs by status and the empty texts | AC-1 to AC-5 |
| SPEC-013, AC-9 to AC-11, and "out of scope": no message while waiting and no closing by who opened it | AC-11 to AC-16 |
| SPEC-015, AC-8 to AC-10: an answer without having read the last message, and the text of the closing | AC-22 and AC-23 |
| SPEC-015, AC-15: of who opened the ticket, only the name and the e-mail | Also the name of the account, which the admin already sees in the accounts (SPEC-017) |

## Acceptance criteria

Interface texts in pt-BR, as they must appear. In the examples it is Wednesday, 30/12/2026, in Brasília.

**Finding**

- **AC-1** · Given tickets of several months, when `/support` opens, then under "Suporte" and "Não inclua dados de pacientes nos chamados." there is "Abrir chamado", "Buscar nos chamados", "Situação" and the list, by the month of the last activity ("Dezembro de 2026"), each ticket with its subject, "CH-1045 · Hoje, 08:40" ("CH-1038 · 28/12, 17:12", with the year in another one) and "Aberto", "Respondido" or "Fechado"; more than 10 have the pages of SPEC-022, in their form of the phone.
- **AC-2** · Given a search by "impressao", "CH-1038" or "1038", then the list follows the rule of "Search" 250 ms after the last key, with "1 chamado encontrado" (or "2 chamados encontrados", told to a screen reader) and "Limpar busca"; `%` and `_` are searched as text, and a search or a situation goes back to the first page.
- **AC-3** · Given "Situação" with "Todas", "Aberto", "Respondido" and "Fechado", when "Fechado" is chosen, then only the closed ones are listed, with their number and "Limpar filtro"; an unknown status in the address of the page shows all of them.
- **AC-4** · Given a search or a filter that finds nothing, then the list gives way to "Nenhum chamado encontrado", "Confira a palavra ou o código. A busca olha o assunto e o código do chamado." and the button that clears it, and the conversation gives way to "Não achou o que procurava?", "Abra um chamado e a equipe responde por aqui." and "Abrir chamado".
- **AC-5** · Given no ticket at all, then `/support` shows "Nenhum chamado ainda", "Teve um problema ou uma dúvida? Abra um chamado e a equipe do Favo responde por aqui." and one "Abrir chamado", without the search nor the filter.

**Conversation**

- **AC-6** · Given the computer, then the list is at the left and the conversation at the right: `/support` shows the first ticket of the list and `/support/<id>` that one, marked in the list with `aria-current="true"`; choosing another changes only the conversation and takes the focus to its title, and what is loaded again in the list never changes the conversation being read.
- **AC-7** · Given the phone, then `/support` shows only the list, and `/support/<id>` only the conversation, with the link "Suporte", which goes back to the list as it was left.
- **AC-8** · Given a ticket opened on 28/12/2026 with 4 messages, then its top has the subject, "CH-1038", "Copiar código", "Aberto em 28/12/2026. 4 mensagens." ("Aberto hoje. 1 mensagem."; closed, "Aberto em 28/12/2026, fechado em 30/12/2026." or "Aberto e fechado em 12/11/2026.") and its status.
- **AC-9** · Given the same ticket, then its history is a list, the oldest first: "Você abriu o chamado" with "28/12/2026, 15:30"; each message, with "Você" or "Suporte Favo", the time and the whole text with its line breaks; the day ("Hoje, 30 de dezembro") before the first item of each following day; and, while it is open, "Aguardando a resposta da equipe" at the end.
- **AC-10** · Given "Copiar código", then "CH-1038" goes to the clipboard, with the toast "Código copiado."; when the browser refuses, "Não foi possível copiar. Selecione o código e copie." is shown beside it.

**Writing and closing**

- **AC-11** · Given an answered ticket, then "Sua resposta", "Enviar resposta" and "Resolveu, fechar chamado" are at the end; sent, the message enters the history, the ticket is "Aberto", with "Resposta enviada.".
- **AC-12** · Given an open ticket, then "Acrescentar mensagem" and "Fechar chamado" are at the end; the first opens "Nova mensagem", with "Não inclua nomes nem dados de pacientes.", "Enviar mensagem" and "Cancelar"; sent, the API answers 201, the message enters the history, the ticket goes on "Aberto", with "Mensagem enviada.", and does not lose its place among the ones that wait for the platform.
- **AC-13** · Given a message already stored, when the same `id` is sent again for that ticket with the same text, then the API answers 200 with the ticket and stores no other, whatever its status by then; with another text, or an `id` used elsewhere, it answers 409 "Esta mensagem já foi enviada. Copie o que digitou e recarregue a página.".
- **AC-14** · Given "Resolveu, fechar chamado" or "Fechar chamado", then a dialog asks "Fechar este chamado?", with "Ele não poderá ser reaberto. A conversa continua no histórico e você pode vincular um chamado novo a este.", the red "Fechar chamado" and "Voltar", and also "O texto digitado será perdido." when something was typed and not sent; confirmed, the ticket is "Fechado", with "Chamado fechado.", for both sides.
- **AC-15** · Given an answer that arrived after she opened the ticket, so that `lastMessageId` is no longer the last one, when she closes it, then the API answers 409 "Chegou uma mensagem nova neste chamado. Recarregue a página antes de fechar." and nothing changes, also when both happen at the same time; given a ticket already closed, it answers 200 with the ticket as it is.
- **AC-16** · Given a closed ticket, then its history ends with "Você fechou o chamado" or "A equipe fechou o chamado", with the date and time when they are known, "Este chamado foi encerrado e não pode ser reaberto. Se o problema voltar, abra um chamado novo vinculado a este: a equipe verá a conversa anterior." and "Abrir chamado vinculado"; a message sent to it answers 409 "Este chamado não aceita resposta agora. Copie o que digitou e recarregue a página.", and no route opens it again.

**Opening and linking**

- **AC-17** · Given "Abrir chamado", then the drawer of SPEC-022 (AC-1 to AC-8) opens at `/support/new` with "Assunto", "Mensagem", with "Não inclua nomes nem dados de pacientes.", "Código de um chamado anterior", with "Opcional. Vincula a um chamado seu já fechado. Ex.: CH-1038", "Enviar chamado" and "Cancelar"; leaving with something typed asks as in SPEC-013 (AC-12); sent, the new ticket opens with "Chamado enviado.".
- **AC-18** · Given "Abrir chamado vinculado" in CH-1038, then the drawer opens with that code filled in; given a code filled in there or typed ("ch-1038" and "1038" are the same), then the field gives way to "CH-1038", "Erro ao imprimir a anamnese", "Fechado em 30/12/2026" (or "Fechado", without a known date) and "Remover", which empties it; if it cannot be read because of a failure, the code stays typed and the API decides when it is sent.
- **AC-19** · Given a code that does not exist, or is of a ticket of someone else or not closed, then "Nenhum chamado seu, já fechado, tem este código. Confira." is under the field, the same for all of them; when it is sent, the API answers 400 with that text in `fields.linkedCode` and stores nothing.
- **AC-20** · Given a ticket sent with a code, then it is stored linked to that one, and sending it again with the same `id` and another code answers the 409 of SPEC-013 (AC-4); its history has, after the opening, "Vinculado ao CH-1038: Erro ao imprimir a anamnese" with "Ver conversa", which opens it; and the old one has, after the closing, "Este chamado continuou no CH-1046: Impressão da anamnese em várias páginas." with "Ver o chamado novo", once for each that continues it.

**Platform admin**

- **AC-21** · Given `/admin/tickets`, then "Chamados" has the same list, search and conversation, with "Assunto, código ou conta" in the search and the name of the account in each ticket; "Aberto" lists first who has waited longest; nothing found says "Nenhum chamado tem esse assunto, código ou conta."; no ticket at all, "Nenhum chamado ainda"; and there is no way to open one.
- **AC-22** · Given an open ticket, then the admin sees "Consultório Helena Prado. Aberto hoje.", the e-mail of who opened it, "Helena Prado" in the place of "Você", "Aguardando a sua resposta", "Resposta", "Enviar resposta" and "Fechar chamado"; answered, it is "Respondido", with "Resposta enviada." and "Aguardando a resposta de Helena Prado", without the form, as in SPEC-015 (AC-6 to AC-8).
- **AC-23** · Given a message added after the admin opened the ticket, when the answer is sent, then the API answers 409 "Chegou uma mensagem nova neste chamado. Leia antes de responder." and stores nothing, also when both happen at the same time; the screen shows the new message and keeps what was typed, which can then be sent.
- **AC-24** · Given "Fechar chamado" by the admin, then the dialog has "Fechar este chamado?", "Ele não poderá ser reaberto. Quem abriu pode vincular um chamado novo a este pelo código.", "Fechar chamado" in red and "Voltar", with the rules of SPEC-015 (AC-9 and AC-10); the history says "A equipe fechou o chamado" or "Helena Prado fechou o chamado".

**What already exists**

- **AC-25** · Given the tickets stored before this spec, when the migration runs, then each has a code, in the order they were opened, the first one being CH-1001, and a new ticket gets the number after the last; their messages, dates and status do not change, `lastActivityAt` is the time of the last message, and the closed ones have `closedBy: "platform"`, the only side that could close them, with `closedAt` null, and say only "Aberto em 12/11/2026. Fechado.".
- **AC-26** · Given two tickets opened at the same time, then they get different codes; and a code or a number sent in the body of a ticket is ignored.

**Failures, access and edges**

- **AC-27** · Given a ticket of someone else, of her account or not, or an `id` that does not exist or is not valid, when it is read, replied to or closed, then the API answers 404 "Chamado não encontrado." and changes nothing, and the page shows it beside the list, with "Ver chamados"; the search, its number and `linkedTo` never carry a ticket of someone else.
- **AC-28** · Given the token of a platform admin in any route of `/api/support-tickets`, the closing included, or of a psychologist in one of `/api/platform-admin/tickets`, then the API answers 403 "Você não tem acesso a esta área."; without a valid token, 401 "Entre para continuar.".
- **AC-29** · Given a search over 200 characters, then the API answers 400 "Informe uma busca de até 200 caracteres."; an unknown `status`, 400 "Escolha entre abertos, respondidos e fechados."; a `lastMessageId` or the `id` of a message absent or not valid, 400 "Recarregue a página e tente de novo.".
- **AC-30** · Given the list or the conversation loading, then its side says "Carregando..."; given a failure of one, then only it has "Algo deu errado. Tente novamente em instantes." with "Tentar novamente"; given a failure when sending or closing, then what was typed stays, with the same message, and sending again never stores it twice (AC-13).
- **AC-31** · Given the answers to the platform admin, then of who opened a ticket they have only the name, the e-mail and the name of the account; and no log line or error answer of any of these routes carries a subject, a message, a search, a name or an e-mail, and the answers have `Cache-Control: no-store`.
- **AC-32** · Given a screen of 360 px, a subject of 120 characters without spaces and an account name of 200, when the list, the conversation or the drawer opens, then nothing goes past the side of the screen.
- **AC-33** · Given a screen reader, then the list and the conversation are regions named "Chamados" and by the subject of the ticket, the history is an ordered list, and each message is read with who wrote it, the date and the time, even when only the time is seen.

## Out of scope

- Reopening a ticket, by any side, and closing by itself one that nobody answers.
- Attachments: US-015 (#137). A warning by e-mail of a new ticket or of an answer.
- Linking a ticket already open, more than one old ticket, or one that is not closed.
- The number of open tickets in the menu of the admin, which the prototype draws: the numbers of the menu are of SPEC-021, which covers the ones of the psychologist.
- Searching inside the messages, notes of the team and assigning a ticket.
- The patterns of the drawer, of the dialogs and of the lists: SPEC-022. The schedule, the finances and the account: SPEC-023.

## Risks and questions

- The owner ordered the development of the six parts of the approved prototype without stops (2026-12-30), so this spec is implemented while it is in review: its approval comes with the pull request that brings it (blocks no AC).
- Decided by the agent where the prototype is silent; none blocks AC-1:
  - **The order of the list (AC-1)** is by the last activity, the closing included; the drawings do not agree with one another.
  - **The admin opens on every ticket (AC-21)**, as drawn, and no longer on the open ones; "Aberto" keeps the queue, from who has waited longest, and stays in the address.
  - **An answer needs the last message (AC-23):** since who opened the ticket can now write at any time, an answer could otherwise mark as answered a message nobody read.
  - **The first code is CH-1001 (AC-25)**, so that all have four digits, as drawn; after CH-9999 comes CH-10000.
- The code is one sequence for the whole platform, so that the team finds a ticket by it: whoever opens two tickets can guess how many were opened between them. It tells nothing about whom (blocks no AC).
- The search stays in the address, and so in the history of the browser, as the one of the accounts (SPEC-017): the subject of a ticket should not have patient data, and the page asks for it.
- The API and the web change together: a page still open from before the update gets the 400 of AC-29 when it sends a reply, and has to be reloaded.
- The data map gains the closing and the link of a ticket with the implementation (`docs/privacy/data-map.md`). What is done with a ticket that has patient data still waits for the retention policy (SPEC-013, risks).

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`
