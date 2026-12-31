# SPEC-033 · Register the place, the rooms and the renters

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-020 (#190)
- **Issue:** #201
- **Type:** feat
- **Area:** `apps/api` (new `clinics` module), `packages/shared` (`clinics`), `apps/web` (`/clinic`, menus)
- **Source:** US-020 (#190); prototype in Figma, approved by the owner on 2026-12-30 ("Clínica" and "Só aluga salas", with their phone versions)
- **Related ADRs:** ADR-022, ADR-023

## Problem

Who sublets rooms has nowhere in Favo to say where the place is, which rooms it has, what each one costs and who rents them. Everything that comes after (renting without a double booking, receiving, being found by who looks for a room) starts from these three registers.

## Users

- **Owner or member of an account that sublets rooms** (`subletsRooms`, SPEC-032): fills them in once and corrects them now and then, on the computer or the phone.
- **Renter:** here is only a record of the clinic, without access to anything. The person does not need an account.
- **Platform admin:** sees none of it.

## Contracts and integrations

These routes are created by this spec. They require the access token of an account with `subletsRooms`, and the account is always the one of the token.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/clinic/place` | `{ place }`: the place of the account, or `null` while not registered |
| PUT | `/api/clinic/place` | Registers or corrects the place |
| GET | `/api/clinic/rooms` | Every room of the account and whether it has a place (`{ hasPlace, rooms }`), in the order of the name ("Sala 2" before "Sala 10") |
| POST | `/api/clinic/rooms` | Registers a room |
| PUT | `/api/clinic/rooms/:id` | Corrects a room |
| GET | `/api/clinic/renters` | Every renter of the account, in the order of the name |
| POST | `/api/clinic/renters` | Registers a renter |
| PUT | `/api/clinic/renters/:id` | Corrects a renter |

Web routes: `/clinic/rooms`, `/clinic/place` and `/clinic/renters`; `/clinic` opens `/clinic/rooms` until SPEC-034. Who sees patients and sublets has "Clínica" in the menu, and its pages have the tabs "Ocupação" (SPEC-034), "Salas", "Locatários", "Pedidos" (SPEC-035) and "Recebimentos" (SPEC-034), each from the spec that brings it. Who only sublets has these pages straight in the menu (SPEC-032), without tabs.

**The place** (table `clinic_places`, one per account)

| Field (screen) | Rule | Message when it fails |
| -------------- | ---- | --------------------- |
| Nome do local | 3 to 200 characters; comes filled in with the name of the account | "Informe o nome do local, com 3 a 200 caracteres." |
| CEP | 8 digits | "Informe um CEP com 8 números." |
| Número | 1 to 20 characters ("300", "120, sala 42", "S/N") | "Informe o número, ou S/N." |
| Rua | 3 to 200 characters | "Informe a rua." |
| Bairro | 2 to 100 characters | "Informe o bairro." |
| Cidade | 2 to 100 characters | "Informe a cidade." |
| Estado | One of the 27 acronyms | "Escolha o estado." |
| O local tem | Any of: Entrada acessível, Recepção, Wi-Fi, Estacionamento | — |

**A room** (table `rooms`)

| Field (screen) | Rule | Message when it fails |
| -------------- | ---- | --------------------- |
| Nome | 1 to 60 characters, not repeated in the account, whatever the capitals and accents | "Informe o nome da sala, com até 60 caracteres." / "Você já tem uma sala com este nome." |
| Pessoas | Whole number from 1 to 100 | "Informe de 1 a 100 pessoas." |
| Valor por hora, Valor por turno | At least one; each from R$ 0,01 to R$ 99.999,99, typed as in SPEC-007 | "Informe o valor por hora, por turno ou os dois." / "Informe um valor de R$ 0,01 a R$ 99.999,99." |
| A sala tem | Any of: Isolamento acústico, Material para crianças, Divã | — |
| Mostrar esta sala para quem procura | Yes or no; marked in a new room, as in the prototype | — |
| Fora de uso | Yes or no; only when correcting | — |

**A renter** (table `renters`, personal data: name, CRP, phone and e-mail)

| Field (screen) | Rule | Message when it fails |
| -------------- | ---- | --------------------- |
| Nome completo | 3 to 200 characters | "Informe o nome completo." |
| CRP | Optional; the format of SPEC-001, not repeated in the account, with or without leading zeros | "Informe o CRP no formato 00/000000." / "Já existe um locatário com este CRP." |
| Telefone | Optional; the rule of SPEC-004 | "Informe um telefone com DDD." |
| E-mail | Optional; a valid address | "Informe um e-mail válido." |

`docs/privacy/data-map.md` is updated with the three tables: the clinic is the controller of the data of its renters.

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**The place**

- **AC-1** · Given an account that sublets and has no place yet, when `/clinic/place` opens, then it is titled "Dados do local", with "É o que aparece para quem procura uma sala.", the fields of the table, "Nome do local" filled in with the name of the account and the button "Salvar e cadastrar sala".
- **AC-2** · Given that form filled in, when it is saved, then the API stores the place in her account, the toast "Dados do local salvos." is shown, and `/clinic/rooms` opens with the form "Nova sala" open.
- **AC-3** · Given a place registered, when "Dados do local" is chosen in `/clinic/rooms`, then the form shows what is stored, the button says "Salvar", and saving goes back to `/clinic/rooms` with the same toast.
- **AC-4** · Given invalid fields, when the place is saved, then the API answers 400 and changes nothing, and each message of the table appears under its field, keeping what was typed.
- **AC-5** · Given the CEP typed as "04000-000" or "04000000", when it is saved, then it is stored as "04000000" and shown as "04000-000", and no other site is called to find the address.

**The rooms**

- **AC-6** · Given an account without a place, when `/clinic/rooms` opens, then it says "Cadastre o local antes das salas." with the button "Cadastrar local", which opens `/clinic/place`; a room sent to the API then answers 409 with the same message.
- **AC-7** · Given a place and no room, then `/clinic/rooms` says "Nenhuma sala cadastrada." with the button "Nova sala".
- **AC-8** · Given "Nova sala" with name "Sala 5", 3 people, "45,00" by the hour and "150,00" by the shift, when it is saved, then the API answers 201 with `hourlyPrice: "45.00"` and `shiftPrice: "150.00"`, and the list shows "Sala 5", "até 3", "R$ 45,00", "R$ 150,00", "Ativa" and "Editar", with the toast "Sala cadastrada.".
- **AC-9** · Given a room for 10 people, then its places are shown as "grupo, até 10"; from 5 people on it is a group, and up to 4 it is "até 4".
- **AC-10** · Given a room with only one of the two prices, then the other one is shown as "—"; with none, the API answers 400 "Informe o valor por hora, por turno ou os dois.".
- **AC-11** · Given "Sala 1" registered, when another one is saved as " sala 1 ", or the two are sent at the same moment, then only one exists, and the other answers 409 "Você já tem uma sala com este nome." under the field; another account may have a "Sala 1".
- **AC-12** · Given "Editar", when the data of a room is changed and saved, then the list shows the new data and the toast "Sala atualizada."; the rentals already booked keep their price (SPEC-034).
- **AC-13** · Given a room, when "Fora de uso" is marked and saved, then the list shows "Fora de uso" in place of "Ativa", nothing is deleted, and it can be put back in use the same way. There is no button to delete a room.
- **AC-14** · Given invalid fields, when a room is saved, then the API answers 400 with the messages of the table and changes nothing, and the screen shows each one under its field, keeping what was typed.

**The renters**

- **AC-15** · Given no renter, when `/clinic/renters` opens, then it says "Nenhum locatário cadastrado." with the button "Novo locatário".
- **AC-16** · Given "Novo locatário" with a name, a CRP, a phone and an e-mail, when it is saved, then the API answers 201, and the list shows the name, "06/678901", "(11) 91234-1105", "Só registro" under "Acesso" and "Editar", with the toast "Locatário cadastrado."; nothing is sent to the person.
- **AC-17** · Given a renter who is not a psychologist, when only the name is filled in, then it is accepted, and the list shows "—" where there is no CRP or phone.
- **AC-18** · Given a renter with the CRP "06/004700", when another one is saved with "06/4700", then the API answers 409 "Já existe um locatário com este CRP." under the field and creates nothing; in another account the same CRP is accepted.
- **AC-19** · Given a CRP that belongs to someone with an account in Favo, when the renter is saved, then the answer is the same as with any other: nothing tells that the person uses Favo.
- **AC-20** · Given "Editar", when the data of a renter is corrected and saved, then the list shows it and the toast "Locatário atualizado."; invalid fields answer 400 with the messages of the table, keeping what was typed.

**Menu, failure and access**

- **AC-21** · Given an account that sees patients and sublets, then "Clínica" comes after the other areas in the side menu, and in "Mais" on the phone; given one that only sublets, then "Salas" and "Locatários" are in the places of SPEC-032.
- **AC-22** · Given a form with something typed, when it is closed, or an item of the menu is chosen, then the app asks before losing it, as in the other forms.
- **AC-23** · Given a network failure or a 5xx answer, when a page loads, then it says "Algo deu errado. Tente novamente em instantes." with "Tentar novamente", and not that there is nothing registered; when a form is saved, then the same message is shown in it, and what was typed is kept.
- **AC-24** · Given the room or the renter of another account, or an id that does not exist or is not valid, when it is changed, then the API answers 404 "Sala não encontrada." or "Locatário não encontrado." and changes nothing; the lists never have what is of another account, and an account id sent in the body is ignored.
- **AC-25** · Given an account without `subletsRooms`, or a platform admin, when any of these routes is called, then the API answers 403 "Você não tem acesso a esta área.", and `/clinic` leads to the first page of that person; without a valid token, 401 "Entre para continuar.".
- **AC-26** · Given an account that turns off "Alugo salas para outros profissionais" and turns it on again, then its place, rooms and renters are as they were.
- **AC-27** · Given any of these routes, then no log line carries the name, the CRP, the phone or the e-mail of a renter.
- **AC-28** · Given a screen of 360 px, a room whose name has 60 characters and a renter whose name has 200, both without spaces, when the pages open, then each row is a card with the same data, and nothing goes past the side of the screen.

## Out of scope

- The occupation, the rentals and what is received: SPEC-034.
- Showing the rooms to who looks for one, the requests and the invitation of a renter to see the own rentals ("Convidar para ver as próprias locações"): SPEC-035 (US-021). Until then every renter is "Só registro", and the option is not shown.
- The photos of the place and of the rooms: SPEC-036.
- More than one place in an account, opening hours, a floor plan and prices that change by day or by renter.
- Deleting a room or a renter.
- Filling in the address from the CEP.

## Risks and questions

- The owner ordered the development of the approved prototype without stops (2026-12-30), so this spec is implemented while it is in review: its approval comes with the pull request that brings it (blocks no AC).
- Decided here, for the owner to confirm: from 5 people on a room is a "grupo" (AC-9), as the prototype shows the label only in a room for 10; one of the two prices is enough (AC-10), as the prototype's search shows rooms with only one; and only the name of a renter is required (AC-17), because the option in "Minha conta" says "outros profissionais", who may have no CRP.
- "Mostrar esta sala para quem procura" comes marked, as in the prototype. Until SPEC-035 nothing shows the rooms to anyone; when it arrives, the ones marked start to appear, with the address of the place. Nothing is in production before that.
- The lists of rooms and renters come whole, without pages: a clinic has tens of them, and the forms of SPEC-034 choose from the same list (blocks no AC).
- Two members correcting the same room or renter at the same time: the last one to save wins, without a warning (blocks no AC).
- How long the data of a renter who left is kept goes with the retention policy (#98); until then it is only corrected.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Tests: clinics = `apps/api/test/clinics.e2e-spec.ts`; web = `apps/web/src/pages/clinic/Clinic.test.tsx`; schema = `packages/shared/src/clinics.test.ts`.

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | clinics and web · AC-1 | ✅ |
| AC-2 | clinics and web · AC-2 | ✅ |
| AC-3 | clinics and web · AC-3 | ✅ |
| AC-4 | clinics and web · AC-4 | ✅ |
| AC-5 | clinics, schema and web · AC-5 | ✅ |
| AC-6 | clinics and web · AC-6 | ✅ |
| AC-7 | web · AC-7 | ✅ |
| AC-8 | clinics and web · AC-8 | ✅ |
| AC-9 | schema and web · AC-9 | ✅ |
| AC-10 | clinics, schema and web · AC-10 | ✅ |
| AC-11 | clinics and web · AC-11 | ✅ |
| AC-12 | clinics and web · AC-12 | ✅ |
| AC-13 | clinics and web · AC-13 | ✅ |
| AC-14 | clinics, schema and web · AC-14 | ✅ |
| AC-15 | web · AC-15 | ✅ |
| AC-16 | clinics and web · AC-16 | ✅ |
| AC-17 | clinics, schema and web · AC-17 | ✅ |
| AC-18 | clinics and web · AC-18 | ✅ |
| AC-19 | clinics · AC-19 | ✅ |
| AC-20 | clinics and web · AC-20 | ✅ |
| AC-21 | web · AC-21; the order of the menu in `apps/web/src/pages/AccountProfiles.test.tsx` · AC-9 | ✅ |
| AC-22 | web · AC-22 | ✅ |
| AC-23 | web · AC-23 | ✅ |
| AC-24 | clinics and web · AC-24 | ✅ |
| AC-25 | clinics and web · AC-25 | ✅ |
| AC-26 | clinics · AC-26 | ✅ |
| AC-27 | clinics · AC-27 | ✅ |
| AC-28 | By hand, in the browser at 1440, 390 and 360 px, with a room of 60 characters and a renter of 200, both without spaces | ✅ |

Decided while implementing:

- `hasPlace` comes with the rooms, so the page of the rooms knows which of the two empty states to show without a second request.
- `/clinic/place` is part of "Salas": it is marked in the menu of who only sublets, and it has no tab.
- A price is refused under "Valor por hora" when both are missing.
- `listed` and `outOfUse` are required by the API: a default would put a room back in use when a change leaves them out.
