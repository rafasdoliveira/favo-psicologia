# SPEC-035 · Find a room and follow my rentals

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-021 (#191)
- **Issue:** #203
- **Type:** feat
- **Area:** `apps/api` (`rentals`, `clinics`, `mail`), `packages/shared` (`rooms`), `apps/web` (`/rooms`, `/clinic/requests`, `/clinic/renters`, `/rental-invite`, menus)
- **Source:** US-021 (#191); prototype in Figma, approved by the owner on 2026-12-30 ("Salas", "Clínica" and "Só aluga salas", with their phone versions); SPEC-033 and SPEC-034
- **Related ADRs:** ADR-022, ADR-023, ADR-025

## Problem

A psychologist who needs a room depends on acquaintances and messaging groups to find one, and who has a free room depends on the same to fill it. Once they agree, the renter has no way to see the booked times and what is paid, except by asking the clinic.

## Users

- **Psychologist who sees patients** (`seesPatients`, SPEC-032), with or without rooms of her own: searches, sends requests and follows her rentals, on the computer or the phone.
- **Owner or member of an account that sublets rooms** (`subletsRooms`): answers the requests and invites the renters already registered.
- **Who only sublets:** does not search.
- **Platform admin:** sees none of it.

## Contracts and integrations

These routes are created by this spec; the user and the account are always the ones of the token.

| Method | Path | For | Use |
| ------ | ---- | --- | --- |
| GET | `/api/rooms/places` | `seesPatients` | The cities and neighbourhoods with rooms to rent |
| GET | `/api/rooms?city=&state=&neighbourhood=&weekday=&shift=&page=&size=` | `seesPatients` | The rooms found and, when there is none, where else there are |
| GET | `/api/rooms/:id` | `seesPatients` | One room |
| POST | `/api/rooms/:id/requests` | `seesPatients` | Sends a request |
| GET | `/api/my-rentals?page=&size=` | `seesPatients` | The own rentals and requests |
| POST | `/api/rental-invites/read`, `/api/rental-invites/accept` | `seesPatients` | Shows and accepts the invitation of the token in the body |
| GET | `/api/clinic/requests?page=&size=` | `subletsRooms` | The requests received, the most recent first |
| POST | `/api/clinic/requests/:id/accept`, `/api/clinic/requests/:id/decline` | `subletsRooms` | Answers a request |
| POST | `/api/clinic/renters`, PUT `/api/clinic/renters/:id` | `subletsRooms` | SPEC-033, now with `invite` (true or false; left out, it stays as it is) and `resend` |
| — | Resend (ADR-025) | — | Sends the invitation |

**A room is in the search** when it has "Mostrar esta sala para quem procura", is not "Fora de uso", its account is active and has `subletsRooms`, and it is not of the account that searches.

**What each side sees of the other**

| Who | Sees | Never sees |
| --- | ---- | ---------- |
| Who searches, of the clinic | The name and the address of the place, what the place and the room have, how many people, the prices and which shifts are free | The name, e-mail, CRP, CPF or CNPJ of the owner; who rents, at what times and for how much; rooms not shown in the search |
| The clinic, of who asks | The name, the CRP, the phone typed in the request, the message and what is asked for; after accepting, the rentals | The e-mail, the patients, the schedule, the records and the rentals in other places |
| The renter linked to the clinic | The own rentals: time, place, room, situation and amount | The other renters, the occupation and the data the clinic wrote about the renter |

**Free shift:** a shift of a weekday (the ones of SPEC-034) is free when no rental not cancelled of the room, "Uso próprio" included, touches it on the next 4 dates of that weekday, counted from tomorrow in Brasília time. "O dia todo" is the three shifts.

**Fields of the request** (table `room_requests`, personal data: name, CRP, phone and message)

| Field (screen) | Rule | Message when it fails |
| -------------- | ---- | --------------------- |
| Dia | "Toda segunda" to "Todo domingo", or "Um dia só" | "Escolha o dia." |
| Turno | "Manhã", "Tarde" or "Noite" | "Escolha o turno." |
| A partir de ("Data", with "Um dia só") | A real date, from today to one year ahead | "Informe uma data de hoje até um ano à frente." |
| Telefone | Required; the rule of SPEC-004; comes filled in with the one of her last request | "Informe um telefone com DDD." |
| Mensagem | Optional, up to 500 characters | "Use até 500 caracteres na mensagem." |

`renters` gets the account it is linked to, since when, and the invitation (only the hash of the token is stored). `docs/privacy/data-map.md` is updated.

## Acceptance criteria

Interface texts in pt-BR, as they must appear. In the examples it is Wednesday, 30/12/2026.

**Search**

- **AC-1** · Given rooms in the search in Pinheiros, São Paulo, when a psychologist opens "Salas" (`/rooms`) and chooses "São Paulo, SP", "Pinheiros" and "Quinta", then it shows "3 salas em Pinheiros" and, for each room with a free shift on Thursday, "Sala 1, Espaço Ipê", "Rua Exemplo, 120, Pinheiros", "R$ 45,00 por hora, R$ 150,00 por turno" (or only the price it has) and "Livre quinta de manhã".
- **AC-2** · Given the filters, then "Cidade" and "Bairro" offer only the ones with rooms in the search, in alphabetical order, "Bairro" also "Todos", "Dia" "Qualquer" and the days from "Segunda" to "Domingo", and "Turno" "Qualquer", "Manhã", "Tarde" and "Noite"; what is chosen is in the address, so a reload shows the same. With only one city, it comes chosen; with more, the page asks "Escolha uma cidade para ver as salas.".
- **AC-3** · Given the same neighbourhood written "Vila Mariana" and "vila  mariana" by two clinics, then it is one choice, and brings the rooms of both.
- **AC-4** · Given "Turno" "Tarde", then only the rooms free in the afternoon of the day chosen are shown, or of any day with "Qualquer".
- **AC-5** · Given a room free on more than one shift of the day chosen, then it says "Livre quinta de manhã e à noite", or "Livre quinta o dia todo"; with "Qualquer" in "Dia", it says the first day with a free shift from tomorrow on, and a room without any says "Sem turno livre nas próximas 4 semanas".
- **AC-6** · Given a rental, or "Uso próprio", of 30 minutes on the morning of one of the next 4 Thursdays, then that morning is not free; when it is cancelled, then it is free again.
- **AC-7** · Given no room free in Butantã on Thursday and 3 in Pinheiros, then it says "Nenhuma sala em Butantã na quinta", "Há 3 salas em Pinheiros, no mesmo dia." and "Ver salas em Pinheiros", which changes only the neighbourhood; the one offered is the one with the most rooms in the same city, with the same day and shift. With none, it says "Tente outro dia, turno ou cidade.", without the button.
- **AC-8** · Given no room in the search in all of Favo, then the page says "Nenhuma sala para alugar por enquanto.", without filters.
- **AC-9** · Given a room out of the search by any of its rules, when it is looked for or its address is opened, then it is not in the list, and `/rooms/<id>` says "Esta sala não está mais disponível." with "Voltar para a busca" (the API answers 404).
- **AC-10** · Given a room, when it is chosen, then `/rooms/<id>` shows "Sala 1, Espaço Ipê", the address with the city, "Sala para até 3 pessoas, com isolamento acústico. O local tem recepção, Wi-Fi e entrada acessível." (only what it has), "R$ 45,00 por hora", "R$ 150,00 por turno de 4 horas.", "Livre: quinta de manhã, sexta o dia todo.", "Tenho interesse", and "O combinado é entre vocês": "O Favo mostra a sala e leva o seu pedido. Preço, contrato e pagamento são com quem aluga.".
- **AC-11** · Given the answers of the search and of a room, then they carry only what the table above says who searches sees; no name, contact or document of a person, no renter and no time of a rental.

**Request**

- **AC-12** · Given "Tenho interesse", then the form has the fields of the table, with the day and the shift of the search, "Não cite pacientes." under "Mensagem", and "O que Espaço Ipê recebe": "Helena Prado, CRP 06/123456, seu telefone e esta mensagem.".
- **AC-13** · Given that form filled in, when "Enviar pedido" is chosen, then the API answers 201, the toast says "Pedido enviado para Espaço Ipê.", and the page of the room shows "Pedido esperando resposta" in place of "Tenho interesse".
- **AC-14** · Given a request sent, then the room goes on in the search with the same free shifts, and another person can ask for the same time: a request does not reserve the room.
- **AC-15** · Given a request waiting for the same room, when she sends another one, or two at the same moment, then only one is stored, and the API answers 409 "Você já tem um pedido esperando resposta para esta sala.".
- **AC-16** · Given invalid fields, then the API answers 400 with the messages of the table, stores nothing, and what was typed is kept; given 20 requests of the same account in 24 hours, then the next one answers 429 "Muitas tentativas. Tente novamente em alguns minutos.".
- **AC-17** · Given a name, a CRP or an account sent in the body of the request, then they are ignored: they come from who is signed in.

**The clinic answers**

- **AC-18** · Given requests received, when `/clinic/requests` opens, then it is titled "Pedidos", with "Psicólogos que querem alugar uma sala sua.", and shows who asks, the CRP, the room, what is asked for ("Toda quinta de manhã, desde 07/01/2027", or "Sexta, 08/01/2027, à noite"), when it was received, "Novo", "Aceito" or "Recusado", and "Aceitar" only in the new ones; with none, "Nenhum pedido recebido.".
- **AC-19** · Given "Aceitar", then "Aceitar pedido" shows the name, "CRP 06/789012. (11) 91234-1106", the message, and the room, the charge ("Turno da manhã"), "Começa em" with the first date asked for, the amount of the shift in that room (empty when it has none), "Repetir toda quinta" and "Repetir até", which can all be changed, with the rules of SPEC-034; and "Marcos entra na sua lista de locatários e passa a ver as próprias locações.".
- **AC-20** · Given that form, when "Aceitar e locar" is chosen, then the renter is created with the name, the CRP and the phone of the request, linked to the account of who asked, the rentals are booked, the request is "Aceito", and the toast says "Sala 1 locada para Marcos Vidal."; either all of it is stored, or nothing.
- **AC-21** · Given the room taken at one of the times, when it is accepted, then the API answers 409 with the warning of SPEC-034 (AC-12 to AC-14), no renter or rental is created, and the request goes on as "Novo".
- **AC-22** · Given a renter with the same CRP already in the list and not linked, when the request is accepted, then that record is used and linked, without changing its data, and the form says before "Marcos já está na sua lista e passa a ver também as locações anteriores."; given it linked to another account, then the API answers 409 "Já existe um locatário com este CRP ligado a outra conta. Corrija o cadastro antes de aceitar.".
- **AC-23** · Given "Recusar pedido", then the request is "Recusado", the toast says "Pedido recusado.", and nothing else changes.
- **AC-24** · Given a request already answered, or answered in two tabs at the same moment, then only the first answer counts, and the other gets 409 "Este pedido já foi respondido.".
- **AC-25** · Given an account that only sublets with 2 new requests, then its `/home` also shows "Pedidos novos", "2" and "esperando resposta", which opens `/clinic/requests`.

**The invitation**

- **AC-26** · Given the form of a renter (SPEC-033), then it has "Convidar para ver as próprias locações" and "O que muda com o convite": "A pessoa entra com a conta dela no Favo e vê só as locações dela. Sem o convite, fica só o registro aqui."; when it is marked without an e-mail, then the API answers 400 "Informe o e-mail para enviar o convite.".
- **AC-27** · Given it marked and saved, then an e-mail with the subject "{nome do local} convidou você para ver suas locações no Favo" goes to that address, with a link to `/rental-invite?token=<token>`, valid for 7 days and one use, stored only as a hash, and the list says "Convite enviado" under "Acesso"; the form then has "Enviar de novo", which voids the link before.
- **AC-28** · Given the e-mail service failing, when it is saved, then the renter is stored and the screen says "Locatário salvo, mas o convite não foi enviado. Abra o cadastro e marque o convite outra vez.".
- **AC-29** · Given the link opened without being signed in, then the sign-in opens and comes back to it, and who has no account finds "Criar conta" there; given who is signed in with an account that sees patients, then it says "Espaço Ipê convidou você para ver as locações que faz lá." with "Aceitar convite", which links the record to that account and opens "Minhas locações".
- **AC-30** · Given a link expired, used, voided or that does not exist, then the page says "Este convite não é válido. Peça um novo a quem aluga a sala."; given the account of the clinic itself, "Este convite é da sua própria conta."; given an account already linked to another record of the same clinic, "Sua conta já está ligada a outro cadastro deste local."; nothing changes.
- **AC-31** · Given an invitation accepted, or a renter who came from a request, then the list says "Vê as próprias locações" and the form "Convite aceito": "Bianca vê as próprias locações desde 12/11/2026."; when the option is unmarked and saved, then the renter becomes "Só registro", the person no longer sees the rentals, and nothing is deleted.

**My rentals**

- **AC-32** · Given rentals of hers in one or more clinics, when "Minhas locações" (`/rooms/rentals`) opens, then it shows the ones still to end, the nearest first, and then the ones that ended, the most recent first, each with "30/12, 14:00 às 18:00", the name of the place, the room, "A realizar", "Pendente", "Pago", "Sem cobrança" or "Cancelada", and the amount.
- **AC-33** · Given a request waiting, then above the list there is "Pedido esperando resposta" with "Sala 1, Espaço Ipê. Toda quinta de manhã, desde 07/01/2027."; given one refused, "Pedido recusado" with the same data, for 30 days after the answer.
- **AC-34** · Given the page, then it shows "O que a clínica vê": "Só estes horários e pagamentos. Seus pacientes, sua agenda e seus prontuários ficam só com você."; without rentals or requests, it says "Você ainda não tem locações." with "Procurar sala".
- **AC-35** · Given a clinic that turned off "Alugo salas para outros profissionais", then its rooms leave the search and its waiting requests stay waiting, and the renters go on seeing the rentals they already had.

**Access, failure and edges**

- **AC-36** · Given a psychologist, when she reads `/api/my-rentals`, then no rental of another renter of the same clinic is there, nor any of the renter's records not linked to her account.
- **AC-37** · Given a request of another clinic, or an id that does not exist or is not valid, when it is answered, then the API answers 404 "Pedido não encontrado." and changes nothing.
- **AC-38** · Given an account without the feature of the table of routes, or a platform admin, then the API answers 403 "Você não tem acesso a esta área."; without a valid token, 401 "Entre para continuar."; who only sublets has no search in the menu, and `/rooms` leads to `/home`.
- **AC-39** · Given any of these routes, then no log line carries a name, a CRP, a phone, an e-mail, a message or a token.
- **AC-40** · Given a network failure or a 5xx answer, when a page loads, then it says "Algo deu errado. Tente novamente em instantes." with "Tentar novamente", and not that there are no rooms; when a form is sent, then what was typed is kept.
- **AC-41** · Given the menus, then "Salas" is where SPEC-032 says for who sees patients, with the tabs "Procurar" and "Minhas locações", and "Pedidos" is a tab of "Clínica", or an item of the menu of who only sublets.
- **AC-42** · Given a screen of 360 px and a place whose name has 200 characters without spaces, when these pages and forms open, then nothing goes past the side of the screen.

## Out of scope

- The photos in the search, in the room and in the forms: SPEC-036. Until then no empty space is kept for them.
- Showing the rooms to who has no account, or a map and distances.
- Searching by price, by what the room has, or by the hour.
- Telling by e-mail of a new request, or of its answer; withdrawing a request; a conversation inside Favo.
- Cancelling or changing a rental by the renter: it is agreed with the clinic.
- Joining the own rentals to the schedule or to "Financeiro".
- Checking the identity of clinics and renters.

## Risks and questions

- The owner ordered the development of the approved prototype without stops (2026-12-30), so this spec is implemented while it is in review: its approval comes with the pull request that brings it (blocks no AC).
- Open question for the owner: should the clinic say its opening hours? No approved screen asks for them, so a room without rentals is shown as free also on a Sunday or at night (AC-5 and AC-6). Who does not open at a time takes it with "Uso próprio", every week. It blocks no AC: the rule can get stricter later.
- Decided here, for the owner to confirm: "free" looks at 4 weeks, as most rentals are weekly; "Telefone" was added to the request, because the approved screen says the clinic receives "seu telefone" and Favo does not have it; "Um dia só" was added to "Dia", because the requests drawn include some without "Toda"; and "Repetir até" was added to "Aceitar pedido", as in "Locar sala", because without it the rental would have no end.
- The texts "Pedido enviado ao Espaço Ipê", "O que o Espaço Ipê recebe", "no Butantã" and "Convidada" of the prototype depend on the gender of a name that is typed: they became "para Espaço Ipê", "O que Espaço Ipê recebe", "em Butantã" and "Convite enviado".
- A clinic only learns of a request when it opens Favo, and the psychologist the same with the answer. An e-mail of notice is the natural next step, if the owner wants it.
- A CRP is checked only by its format (SPEC-001), so the clinic decides whom it accepts. In AC-22 the previous rentals of that CRP become visible to who asked: the form says so before.
- A renter without a CRP has no account that sees patients, so cannot follow the own rentals: stays as "Só registro".
- The full address is shown to every psychologist with an account, as in the approved prototype; who sublets a room at home should know it, and "Dados do local" says "É o que aparece para quem procura uma sala.".
- How long the requests are kept, the refused ones included, goes with the retention policy (#98).

## Implementation

Tests: rooms = `apps/api/test/rooms.e2e-spec.ts`; schema = `packages/shared/src/rooms.test.ts`; web = `apps/web/src/pages/rooms/Rooms.test.tsx`; requests = `apps/web/src/pages/clinic/Requests.test.tsx`.

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | rooms, schema and web · AC-1 | ✅ |
| AC-2 | schema and web · AC-2 | ✅ |
| AC-3 | rooms and schema · AC-3 | ✅ |
| AC-4 | rooms and web · AC-4 | ✅ |
| AC-5 | rooms, schema and web · AC-5 | ✅ |
| AC-6 | rooms and schema · AC-6 | ✅ |
| AC-7 | rooms, schema and web · AC-7 | ✅ |
| AC-8 | web · AC-8 | ✅ |
| AC-9 | rooms and web · AC-9 | ✅ |
| AC-10 | schema and web · AC-10 | ✅ |
| AC-11 | rooms · AC-11 | ✅ |
| AC-12 | web · AC-12 | ✅ |
| AC-13 | rooms and web · AC-13 | ✅ |
| AC-14 | rooms · AC-14 | ✅ |
| AC-15 | rooms and web · AC-15 | ✅ |
| AC-16 | rooms, schema and web · AC-16 | ✅ |
| AC-17 | rooms and schema · AC-17 | ✅ |
| AC-18 | schema and requests · AC-18 | ✅ |
| AC-19 | rooms, schema and requests · AC-19 | ✅ |
| AC-20 | rooms and requests · AC-20 | ✅ |
| AC-21 | rooms and requests · AC-21 | ✅ |
| AC-22 | rooms, schema and requests · AC-22 | ✅ |
| AC-23 | rooms and requests · AC-23 | ✅ |
| AC-24 | rooms and requests · AC-24 | ✅ |
| AC-25 | rooms and requests · AC-25 | ✅ |
| AC-26 | rooms, schema and requests · AC-26 | ✅ |
| AC-27 | rooms and requests · AC-27 | ✅ |
| AC-28 | rooms and requests · AC-28 | ✅ |
| AC-29 | rooms and web · AC-29 | ✅ |
| AC-30 | rooms and web · AC-30 | ✅ |
| AC-31 | rooms and requests · AC-31 | ✅ |
| AC-32 | rooms and web · AC-32 | ✅ |
| AC-33 | rooms and web · AC-33 | ✅ |
| AC-34 | web · AC-34 | ✅ |
| AC-35 | rooms · AC-35 | ✅ |
| AC-36 | rooms · AC-36 | ✅ |
| AC-37 | rooms and requests · AC-37 | ✅ |
| AC-38 | rooms and web · AC-38 | ✅ |
| AC-39 | rooms · AC-39 | ✅ |
| AC-40 | web and requests · AC-40 | ✅ |
| AC-41 | web · AC-41; the menus in `apps/web/src/pages/AccountProfiles.test.tsx` (SPEC-032, AC-9) and the tabs in `apps/web/src/pages/clinic/Rentals.test.tsx` | ✅ |
| AC-42 | Looked at in Chrome, at 1440, 390 and 360 px, with a name of 200 characters | ✅ |

Decided while implementing:

- The token of an invitation goes in the body, and not in the address of the API, so that no log of addresses carries it.
- An invitation goes out when it is marked, when the e-mail of who was invited changes and with "Enviar de novo"; another correction sends nothing. When the e-mail fails, the renter stays as "Só registro". An account sends up to 30 a day (429).
- "Livre" of a room free on every weekday names only the days that differ: "Livre: sexta de manhã, nos outros dias o dia todo."; with none, "Livre: todos os dias, o dia todo.". The days start from the one of tomorrow.
- The form comes with the day and the shift of the search or, without them, the first free ones, from the first such weekday a week ahead on. With a date of another weekday, it says "A primeira vez é 14/01/2027.", and the rental starts there.
- "Um dia só" repeats nothing: "Aceitar pedido" comes with "Repetir" unmarked. In a weekly request, "Repetir até" comes empty, for the clinic to choose.
- "Aceitar pedido" has "Cobrança" and "Turno" as in "Locar sala", in place of the single "Turno da manhã" of the prototype, and also says what was asked for.
- "Recusar pedido" asks before: the answer cannot be changed.
- A renter already linked to who asks is used again, and the form says "Marcos já está na sua lista e vê as próprias locações.".
- Unmarking the invitation says, before saving, "Ao salvar, Bianca deixa de ver as próprias locações. Nada é apagado.".
- The form of a renter only says something of the access when the box was touched or an invitation is waiting, so a correction made over old data takes no access away. A link past its 7 days shows as "Convite vencido", with "Enviar de novo".
- "Aceitar pedido" opens at who is asking, with the room asked for. A weekly request answered late starts at the next such weekday; a single day that has passed says "Esta data já passou."; a room out of use since then is said; without any room in use, the request can only be read and refused.
- The request form says when the shift chosen already has a rental in the next 4 weeks, without refusing it.
- Who opens an invitation sees which account is signed in; one that does not see patients is told that the invitation is for who does. Who has no account yet is told to open the link again after creating it.
- "Só estes horários e pagamentos." (AC-34), from the prototype, does not mention the name, the CRP, the phone and the message sent in the request, which the clinic also has: for the owner to confirm.
- The page behind "Aceitar pedido" is the one of the list where the request is: its address opened directly finds only the requests of the first page.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`
