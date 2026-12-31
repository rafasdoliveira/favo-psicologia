# SPEC-034 · Rent the rooms and record what is paid

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-020 (#190)
- **Issue:** #202
- **Type:** feat
- **Area:** `apps/api` (new `rentals` module), `packages/shared` (`rentals`), `apps/web` (`/clinic`, `/clinic/payments`, `/home` of who only sublets)
- **Source:** US-020 (#190); prototype in Figma, approved by the owner on 2026-12-30 ("Clínica" and "Só aluga salas", with their phone versions); the series and the changes of SPEC-005 and SPEC-006, and the situations of SPEC-008
- **Related ADRs:** ADR-022, ADR-023

## Problem

Who sublets rooms keeps the bookings in a diary or in messages. Two people get the same room at the same time and find out at the door; a renter who comes every week is written down again week after week; and at the end of the month nobody knows for sure who has paid.

## Users

- **Owner or member of an account that sublets rooms** (`subletsRooms`): every day, on the computer at the reception or on the phone.
- **Renter:** sees nothing here; the own rentals come with SPEC-035.
- **Platform admin:** sees none of it.

## Contracts and integrations

These routes are created by this spec. They require the access token of an account with `subletsRooms`, and the account is always the one of the token. Dates and times are in Brasília time, and an amount is text with two decimals, as in SPEC-007.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/clinic/rentals?date=<YYYY-MM-DD>` | The occupation of a day: the rentals not cancelled of every room |
| POST | `/api/clinic/rentals` | Rents a room once, or every week (`repeatUntil`) |
| GET | `/api/clinic/rentals/:id` | One rental, with its room, renter and series |
| PUT | `/api/clinic/rentals/:id` | Changes the room, the charge, the date, the time and the amount (`scope`: `this` or `following`, `revision`) |
| POST | `/api/clinic/rentals/:id/cancel` | Cancels it (`scope`) |
| PUT, DELETE | `/api/clinic/rentals/:id/payment` | Marks as paid today; undoes it |
| GET | `/api/clinic/payments?month=<YYYY-MM>&page=&size=` | Totals of the month and the rentals behind them |
| GET | `/api/clinic/home` | What the first page of who only sublets shows |

A rental (table `rentals`): the room, the renter (none for "Uso próprio"), the start and the end, how it is charged (`hour` or `shift`), the amount, the day it was paid, the series, the status (`scheduled` or `cancelled`) and the revision. It has no notes and nothing about patients.

**Fields of "Locar sala"**

| Field (screen) | Rule | Message when it fails |
| -------------- | ---- | --------------------- |
| Locatário | A renter of the account, or "Uso próprio", the first of the list | "Escolha o locatário." |
| Sala | A room of the account in use | "Escolha uma sala em uso." |
| Cobrança | "Por hora" or "Por turno" | "Escolha a cobrança." |
| Data | A real date, from 1900 to 2100; past dates are accepted | "Informe uma data válida." |
| Início, Fim | By the hour: `HH:MM`, the end after the start, on the same day | "Informe um horário válido." / "O fim deve ser depois do início." |
| Turno | By the shift: "Manhã, das 08:00 às 12:00", "Tarde, das 14:00 às 18:00" or "Noite, das 18:00 às 22:00" | "Escolha o turno." |
| Repetir toda semana, Repetir até | Optional; the last date is after the first and at most one year after it, and counts if it falls on the weekday | "Informe uma data final até um ano depois da primeira." |
| Valor | Of each rental, from R$ 0,00 to R$ 99.999,99; not asked in "Uso próprio" | "Informe um valor de R$ 0,00 a R$ 99.999,99." |

**The amount proposed:** by the hour, the hours times the price of the room (90 minutes are 1,5 hour), rounded to the cent, half up; by the shift, the price of the shift. Without that price in the room, the field starts empty.

**Situation**, calculated by the API, with the rules of SPEC-008: "Pago" (paid), "Pendente" (not paid, and it has started), "A realizar" (not paid, and it has not started). A rental with the amount zero is "Sem cobrança" and enters no total; "Uso próprio" has no amount nor situation and is only in the occupation.

## Acceptance criteria

Interface texts in pt-BR, as they must appear. In the examples it is Wednesday, 30/12/2026, 11:00 in Brasília.

**The occupation**

- **AC-1** · Given rooms and rentals, when `/clinic` opens on the computer, then it is titled "Quarta, 30 de dezembro", with the previous day, "Hoje", the next day and "Locar sala", and shows a column for each room in use ("Sala 1, até 3 pessoas"; "Sala 3, grupo, até 10") by the hours from 08:00 to 22:00, with each rental in its place: the name of the renter, "14:00 às 18:00" and, when it is so, "pendente".
- **AC-2** · Given the day changed, then the address keeps it (`/clinic?date=2026-12-31`), so a reload shows the same; a date that is not real opens today.
- **AC-3** · Given a rental that starts before 08:00 or ends after 22:00, then the hours of that day stretch to show it whole; one at 22:30 in Brasília, already the next day in UTC, is on its day of Brasília.
- **AC-4** · Given a room out of use with a rental on that day, then its column is shown; without one, it is not.
- **AC-5** · Given the phone, when `/clinic` opens, then one room is shown at a time, chosen in "Sala", with its rentals and, between them, "Livre" with the free time ("12:00 às 14:00") and "Locar", which opens "Locar sala" with that room, date and time filled in.
- **AC-6** · Given an account without rooms in use, then `/clinic` says "Nenhuma sala em uso." with "Ver salas", which opens `/clinic/rooms`; given rooms and no renter, then "Locar sala" offers "Uso próprio" and "Cadastrar locatário", which opens the form of SPEC-033.

**Rent**

- **AC-7** · Given "Locar sala" with "Íris Campos", "Sala 3" at R$ 45,00 the hour, "Por hora", 30/12/2026, from 14:00 to 16:00, then the form shows "R$ 90,00" and "2 horas a R$ 45,00. Você pode mudar o valor.", with "90,00" in "Valor"; when it is saved, then the API answers 201, the rental is in the occupation and the toast says "Sala 3 locada para Íris Campos.".
- **AC-8** · Given "Por turno", "Manhã, das 08:00 às 12:00", from 07/01/2027, repeated every week until 28/01/2027, in a room at R$ 160,00 the shift, then the form shows "4 locações, R$ 640,00" and "4 quintas a R$ 160,00 por turno. Você pode mudar o valor."; when it is saved, then 4 rentals of one series are created, each with "160.00", and the toast says "4 locações marcadas, de 07/01 a 28/01/2027.".
- **AC-9** · Given an amount typed by hand, when the room, the time or the charge changes, then the amount typed stays; given one not touched, then it follows the change.
- **AC-10** · Given "Uso próprio", when it is saved, then the room is taken for that time with "Uso próprio", without an amount, and the toast says "Horário reservado para uso próprio."; it enters no total.
- **AC-11** · Given invalid fields, when it is sent, then the API answers 400 with the messages of the table and creates nothing, and the screen shows each one under its field, keeping what was typed.

**A room already taken**

- **AC-12** · Given Caio Prates in "Sala 2" from 14:00 to 18:00, when "Sala 2" is asked for from 14:00 to 16:00 of the same day, then the API answers 409, creates nothing, and the form shows "A Sala 2 está ocupada", "Caio Prates, das 14:00 às 18:00. A Sala 3 está livre nesse horário." and "Usar a Sala 3", which changes the room and keeps the rest; there is no way to save it anyway.
- **AC-13** · Given no other room in use free at that time, then the message ends with "Nenhuma outra sala está livre nesse horário.", without the button; given several, then the first one by the name is offered.
- **AC-14** · Given 4 weekly rentals, 2 of them over other ones, when they are sent, then none is created, and the form shows "A Sala 2 está ocupada em 2 das 4 datas" with each date, name and time, up to 5 and then "e mais 3"; the room offered is free on all the dates.
- **AC-15** · Given a rental until 12:00, when the same room is rented from 12:00, then it is accepted; a cancelled rental takes no time.
- **AC-16** · Given two requests for the same room at overlapping times sent at the same moment, by a new rental, a series or a change, then exactly one is stored, and the other gets the 409 of AC-12.

**See, change and cancel**

- **AC-17** · Given a rental chosen in the occupation or in "Recebimentos", then "Locação" opens with the name, "Sala", "Quando" ("30/12/2026, das 14:00 às 16:00"), "Valor", "Pagamento" ("Ainda não recebido" or "Pago em 30/12/2026"), the actions and "Sigilo": "Você vê só a locação. Os pacientes de Íris não aparecem para a clínica.", with the first name.
- **AC-18** · Given "Mudar horário" to 16:00 to 18:00 in the same room, then the form says "R$ 90,00" and "O valor não muda: continuam 2 horas."; when it is saved, then the toast says "Locação de Íris Campos mudada para as 16:00.", and the time from 14:00 to 16:00 is free.
- **AC-19** · Given a change of the duration, of the charge or to a room with another price, then the form shows the new amount proposed and "Valor", to be changed as in AC-7; the renter is shown as text and does not change.
- **AC-20** · Given the 2nd of 4 weekly rentals, when it is changed or cancelled, then the form asks "Somente esta" or "Esta e as seguintes"; with the second, the 2nd to the 4th move by the same difference of days and hours, or are cancelled, the 1st stays, and the toast says "3 locações atualizadas." or "3 locações canceladas.". A rental out of a series is not asked.
- **AC-21** · Given "Cancelar locação", then it asks "Cancelar a locação de Íris Campos?", with "Sala 3, 30/12/2026, das 14:00 às 16:00. O horário volta a ficar livre." and the buttons "Cancelar locação" and "Voltar"; when confirmed, then the rental leaves the occupation, stays stored as cancelled with the moment, and the toast says "Locação cancelada.".
- **AC-22** · Given a cancelled rental, when it is changed, cancelled or paid, then the API answers 409 "Esta locação foi cancelada e não pode ser alterada." and changes nothing; with "Esta e as seguintes", the ones already cancelled are left as they are.
- **AC-23** · Given a rental changed in another tab since the form was opened, when the form is saved, then the API answers 409 "Esta locação foi alterada em outra aba ou aparelho. Confira os dados atuais antes de salvar de novo." and changes nothing, and what was typed is kept.
- **AC-24** · Given the price of a room changed in SPEC-033, then the rentals already booked keep their amount.

**Payment**

- **AC-25** · Given a rental not paid with an amount, when "Marcar como pago" is chosen, then the API stores today's date in Brasília as the day it was paid, "Pagamento" says "Pago em 30/12/2026" and the toast "Pagamento registrado."; it may be paid before it happens.
- **AC-26** · Given a paid rental, when "Desfazer pagamento" is chosen and confirmed, then it is again not paid, with the toast "Pagamento desfeito.".
- **AC-27** · Given a paid rental, when a change would give it another amount, then the API answers 409 "Desfaça o pagamento para alterar o valor." and changes nothing; moving it with the same amount is accepted. With "Esta e as seguintes", the paid ones move and keep their amount.
- **AC-28** · Given a rental with the amount zero, or "Uso próprio", then "Marcar como pago" is not shown; when a payment is sent, then the API answers 409 "Esta locação não tem cobrança.".
- **AC-29** · Given in December 3 paid rentals adding up to R$ 330,00, one of R$ 140,00 that has started and was not paid, and 3 of R$ 380,00 in all still to come, when `/clinic/payments` opens, then it is titled "Dezembro de 2026", with the buttons of the previous and the next month, and shows "Recebido", "R$ 330,00", "3 locações"; "Pendente", "R$ 140,00", "1 locação"; "A realizar", "R$ 380,00", "3 locações"; and the rentals of the month, the most recent first, with "Quando" ("30/12, 18:00 às 20:00"), "Locatário", "Sala", "Situação" and "Valor".
- **AC-30** · Given a rental of 30/11 paid on 05/12, then it counts in November; given one at 21:30 of 31/12 in Brasília, already January in UTC, then it counts in December.
- **AC-31** · Given a month without rentals, then it says "Nenhuma locação neste mês." and the three totals are "R$ 0,00"; cancelled ones and "Uso próprio" are not in the list.

**First page of who only sublets**

- **AC-32** · Given an account that only sublets, when `/home` opens, then under the greeting of SPEC-032 it shows "Locar sala", "Locações hoje" with the number and "em 3 salas", "Recebido no mês" with the amount and "21 locações", "Pendente" with what is owed of any date and "3 locações", and "Hoje", with the time, the renter, the room and the situation of each rental of the day, in order; "Uso próprio" does not count.
- **AC-33** · Given no rental today, then "Hoje" says "Nenhuma locação hoje."; on the phone each rental is a card with the same data.

**Failure and access**

- **AC-34** · Given a network failure or a 5xx answer, when a page loads, then it says "Algo deu errado. Tente novamente em instantes." with "Tentar novamente", and no room is shown as free; when something is saved, then the message is in the form, and what was typed is kept.
- **AC-35** · Given a rental of another account, or an id that does not exist or is not valid, then the API answers 404 "Locação não encontrada."; given the room or the renter of another account in a new rental or in a change, then 400 with the message of the field; nothing changes, and no list has what is of another account.
- **AC-36** · Given an account without `subletsRooms`, or a platform admin, when any of these routes is called, then the API answers 403 "Você não tem acesso a esta área."; without a valid token, 401 "Entre para continuar.".
- **AC-37** · Given any of these routes, then no answer has the patients, the appointments or the records of a renter who also uses Favo, and no log line carries the name of a renter.
- **AC-38** · Given a screen of 360 px, a room whose name has 60 characters and a renter whose name has 200, both without spaces, when the pages and forms open, then nothing goes past the side of the screen; given 12 rooms on the computer, then only the grid scrolls sideways, not the page.

## Out of scope

- What the renter sees, the requests and "Pedidos novos" on the first page: SPEC-035.
- Telling the renter by e-mail or message of a rental booked, changed or cancelled.
- Joining the rentals to the appointments of the psychologist, or their amounts to "Financeiro".
- Charging through Favo, contracts, receipts, fines and part payments; choosing the day of the payment.
- Repeating other than every week, extending a series and rentals that cross midnight.
- Bringing a cancelled rental back: another one is booked.
- Shifts with other hours, and the opening hours of the place.

## Risks and questions

- The owner ordered the development of the approved prototype without stops (2026-12-30), so this spec is implemented while it is in review: its approval comes with the pull request that brings it (blocks no AC).
- Decided here, for the owner to confirm: the prototype shows the morning (08:00 to 12:00) and says "turno de 4 horas"; its rentals of the afternoon go from 14:00 to 18:00; the evening, which appears in a request ("Sexta à noite"), was set from 18:00 to 22:00. For this reason the grid goes to 22:00, and not to 20:00.
- Decided here: "Uso próprio", shown in the occupation but not in the form, is the first choice of "Locatário"; the choice between one rental and the following ones follows SPEC-006, because a weekly rental lasts for months; and a room taken is always refused, unlike the schedule of SPEC-005, which warns and lets her go on.
- "Marcar como pago" stores the day of today, without asking, as in the prototype. Someone who records it days later gets the wrong day; the totals do not change, as they look at the date of the rental.
- AC-16 has to be kept by the database (a constraint over the room and the time, or a lock on the room), not only by a check before writing. A constraint over times needs an extension of PostgreSQL, whose availability in the hosting of ADR-029 (proposed, #96) has to be checked first.
- Mistaking the amount by a rounding is avoided by calculating in exact decimals, in one function of `packages/shared` used by the screen and by the API.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Tests: rentals = `apps/api/test/rentals.e2e-spec.ts`; schema = `packages/shared/src/rentals.test.ts`; web = `apps/web/src/pages/clinic/Rentals.test.tsx`.

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | web · AC-1 | ✅ |
| AC-2 | rentals and web · AC-2 | ✅ |
| AC-3 | rentals and web · AC-3 | ✅ |
| AC-4 | web · AC-4 | ✅ |
| AC-5 | web · AC-5 | ✅ |
| AC-6 | web · AC-6 | ✅ |
| AC-7 | rentals, schema and web · AC-7 | ✅ |
| AC-8 | rentals, schema and web · AC-8 | ✅ |
| AC-9 | schema and web · AC-9 | ✅ |
| AC-10 | rentals, schema and web · AC-10 | ✅ |
| AC-11 | rentals, schema and web · AC-11 | ✅ |
| AC-12 | rentals, schema and web · AC-12 | ✅ |
| AC-13 | rentals, schema and web · AC-13 | ✅ |
| AC-14 | rentals, schema and web · AC-14 | ✅ |
| AC-15 | rentals · AC-15 | ✅ |
| AC-16 | rentals · AC-16 | ✅ |
| AC-17 | rentals and web · AC-17 | ✅ |
| AC-18 | rentals and web · AC-18 | ✅ |
| AC-19 | rentals, schema and web · AC-19 | ✅ |
| AC-20 | rentals and web · AC-20 | ✅ |
| AC-21 | rentals and web · AC-21 | ✅ |
| AC-22 | rentals and web · AC-22 | ✅ |
| AC-23 | rentals, schema and web · AC-23 | ✅ |
| AC-24 | rentals · AC-24 | ✅ |
| AC-25 | rentals and web · AC-25 | ✅ |
| AC-26 | rentals and web · AC-26 | ✅ |
| AC-27 | rentals and web · AC-27 | ✅ |
| AC-28 | rentals and web · AC-28 | ✅ |
| AC-29 | rentals and web · AC-29 | ✅ |
| AC-30 | rentals · AC-30 | ✅ |
| AC-31 | rentals, schema and web · AC-31 | ✅ |
| AC-32 | rentals and web · AC-32 | ✅ |
| AC-33 | web · AC-33 | ✅ |
| AC-34 | web · AC-34 | ✅ |
| AC-35 | rentals and web · AC-35 | ✅ |
| AC-36 | rentals · AC-36 | ✅ |
| AC-37 | rentals · AC-37 | ✅ |
| AC-38 | By hand, in the browser at 1440, 390 and 360 px, with a room of 60 characters and a renter of 200, both without spaces, and with 12 rooms | ✅ |

Decided while implementing:

- AC-16 is kept by a lock on the rows of the rooms (`FOR UPDATE`, always in the order of the ids), taken before looking for what overlaps, so it needs no extension of PostgreSQL.
- A repetition with a single date is a rental out of a series. In a change of "Esta e as seguintes", one that was moved to another room before stays in its room and is checked there; one that would cross midnight, or two that would be in one room at the same time, refuse the whole change. To another shift they all go to it, and one charged by the shift that leaves its hours is charged by the hour, with the same amount.
- A rental in a room that went out of use may still be changed and stay in it.
- "Valor" appears in "Mudar horário" only when the time, the charge or the price changes, as in the prototype: the amount alone is not edited, so a wrong one is corrected by cancelling and booking again (for the owner to confirm).
- With an amount typed by hand, the box shows what will be charged and "Pelo valor da sala, seriam R$ 80,00."; a room without the price of the charge chosen says so under "Valor".
- After a refusal for being outdated, the form shows the rental as it is now and may be saved again over it.
- The rental itself closes with "Fechar", and not with the "Cancelar" of the prototype, which beside "Cancelar locação" could be taken for it.
- On the phone the free time goes from 08:00 to 22:00, also before the first rental and after the last one. A room out of use, there only for the rental it still has, offers none.
- Marking as paid what is already paid keeps the first day. A rental with the amount zero is in the list of the month, without a situation.
- After saving, the occupation it was opened from shows the day of the rental, and "mudada para 31/12, às 14:00" says the date when it is another one.
- The question before cancelling also says, of a paid rental, "O pagamento deixa de contar em Recebimentos." and, of a series, "As canceladas que já foram pagas deixam de contar em Recebimentos." (for the owner to confirm).
- "A Sala 3 está ocupada" and "Sala 3 locada" are for a name that starts with "Sala"; another one, such as "Consultório 1", has a text that agrees with no gender.
- "Locatário" has a search by part of the name, as the list grows with the clinic. In a series, "Valor" says "De cada locação.".
