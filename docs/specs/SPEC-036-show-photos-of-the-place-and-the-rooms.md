# SPEC-036 · Show photos of the place and of the rooms

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-020 (#190)
- **Issue:** #204
- **Type:** feat
- **Area:** `apps/api` (`clinics`, new storage of files), `packages/shared` (`clinics`, `rooms`), `apps/web` (`/clinic/place`, `/clinic/rooms`, `/rooms`)
- **Source:** US-020 (#190); prototype in Figma, approved by the owner on 2026-12-30 ("Clínica" and "Salas", with their phone versions)
- **Related ADRs:** ADR-022, ADR-023, ADR-031 (proposed)

## Problem

Who looks for a room decides by what the room looks like, and SPEC-035 only has the text. Who sublets has the photos on the phone and nowhere to put them. A photo taken during the day may show a patient at the reception, which would reveal that the person is in psychological care.

## Users

- **Owner or member of an account that sublets rooms** (`subletsRooms`): adds and removes photos, mostly from the phone.
- **Psychologist who sees patients** (`seesPatients`): sees the photos of the rooms in the search.
- **Platform admin:** has no screen with them.

## Contracts and integrations

These routes are created by this spec. The files are kept where ADR-031 decides, behind one interface of the API, and the browser only asks the API for them.

| Method | Path | For | Use |
| ------ | ---- | --- | --- |
| POST | `/api/clinic/place/photos`, `/api/clinic/rooms/:id/photos` | `subletsRooms` | Sends one photo (`multipart/form-data`: the file and its `caption`) |
| PUT | `/api/clinic/photos/:id` | `subletsRooms` | Changes the name of a photo |
| DELETE | `/api/clinic/photos/:id` | `subletsRooms` | Removes a photo and its files |
| GET | `/api/photos/:id/:size?expires=&signature=` | Who has the address | The image, `small` or `large` |

`GET /api/clinic/place`, `/api/clinic/rooms`, `/api/rooms` and `/api/rooms/:id` also carry `photos`: `id`, `caption`, and the addresses of the two sizes, signed by the API and valid for 1 hour, because an `<img>` cannot send the access token.

| Rule | Value | Message when it fails |
| ---- | ----- | --------------------- |
| File | JPEG, PNG or WebP, checked by its content, not by its name | "Use uma foto em JPG, PNG ou WebP." |
| Size of the file | Up to 10 MB and 50 megapixels | "A foto deve ter até 10 MB." |
| How many | Up to 8 of the place and 8 of each room | "Você já tem 8 fotos aqui. Remova uma para adicionar outra." |
| Name of the photo (`caption`) | Optional, up to 40 characters | "Use até 40 caracteres no nome da foto." |

What is stored: two images made by the API, `large` (up to 1600 px on the longer side) and `small` (up to 640 px), without the metadata of the original (place, date and device), and never the original. Table `clinic_photos`: the account, the place or the room, the name, the order and the key of the files. `docs/privacy/data-map.md` is updated.

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**Add and remove**

- **AC-1** · Given "Dados do local", when "Adicionar fotos" is chosen and a JPEG of 3 MB is picked, then the API answers 201, and the photo appears under "Fotos do local" with a field for its name, such as "Fachada".
- **AC-2** · Given "Fotos do local" or "Fotos da sala", then "Sem pessoas nas fotos: um paciente poderia ser reconhecido." is shown next to "Adicionar fotos", before any photo is chosen.
- **AC-3** · Given several files picked at once, then they are sent one after the other, each with its progress, and one that fails does not stop the others and says why under it.
- **AC-4** · Given "Nova sala", when photos are picked before saving, then they are sent after the room is stored; if one fails, then the room stays, and the toast says "Sala cadastrada, mas 1 foto não foi enviada.".
- **AC-5** · Given a photo taken on a phone, with the place in its metadata and turned by them, when it is stored, then the two images carry no metadata and are shown the right way up.
- **AC-6** · Given a file that is not an image, a PDF named `foto.jpg` or a broken image, when it is sent, then the API answers 400 "Use uma foto em JPG, PNG ou WebP." and stores nothing.
- **AC-7** · Given a file over 10 MB, or an image over 50 megapixels, then the API answers 400 "A foto deve ter até 10 MB." and stores nothing, without opening the whole image.
- **AC-8** · Given 8 photos of a room, when another one is sent, or two at the same moment with 7 there, then there are never more than 8, and the API answers 409 with the message of the table.
- **AC-9** · Given a photo, when "Remover" is chosen and "Remover esta foto?" is confirmed, then it leaves every screen, its files are deleted from the storage, and the address it had answers 404.
- **AC-10** · Given a name changed to more than 40 characters, then the API answers 400 with the message of the table and keeps the name it had.

**See**

- **AC-11** · Given rooms with photos, when `/rooms` shows them, then each one has the first photo of the room above its name; without one, the first of the place; without any, a neutral space with "Sem foto".
- **AC-12** · Given `/rooms/<id>` on the computer, then the first photo is large and the others, of the room and then of the place, are below it with their names; choosing one makes it the large one, also by the keyboard. On the phone there is one at a time, with "Foto 1 de 4" and buttons for the previous and the next.
- **AC-13** · Given a photo with the name "Recepção", then its alternative text is "Recepção, Espaço Ipê"; without a name, "Foto da Sala 1, Espaço Ipê" or "Foto de Espaço Ipê".
- **AC-14** · Given a photo that fails to load, then its place shows "Foto indisponível", and the rest of the page works.

**Access and failure**

- **AC-15** · Given an address of a photo with the signature changed or older than 1 hour, when it is opened, then the API answers 404 and no image; a page open for longer asks for new addresses when it is used again.
- **AC-16** · Given a room taken out of the search, then its photos are no longer in the answers to who searches; the clinic goes on seeing them.
- **AC-17** · Given the place, the room or the photo of another account, when a photo is sent, renamed or removed, then the API answers 404 "Sala não encontrada." or "Foto não encontrada." and changes nothing.
- **AC-18** · Given an account without `subletsRooms`, or a platform admin, when a photo is sent, renamed or removed, then the API answers 403 "Você não tem acesso a esta área."; without a valid token, 401 "Entre para continuar.".
- **AC-19** · Given the storage failing while a photo is sent, then the API answers 500 "Algo deu errado. Tente novamente em instantes.", no photo is registered, and "Tentar novamente" sends the same file.
- **AC-20** · Given any of these routes, then no log line carries the name of a photo, the name of the file or a signed address.
- **AC-21** · Given a screen of 360 px, when these pages open with 8 photos and names of 40 characters without spaces, then nothing goes past the side of the screen.

## Out of scope

- Finding people in a photo by a program, and a moderation screen for the platform admin.
- Changing the order of the photos, cutting or editing them: the first one sent is the main one.
- Videos and floor plans.
- Files in the support tickets (US-015, #137) and in the documents of a patient: they may use the same storage, with their own rules and specs.

## Risks and questions

- Open question for the owner: where the files live, in ADR-031 (proposed). The recommendation is a private bucket in São Paulo in production and the disk in development. The code can start with the disk; production waits for the acceptance, together with the deploy (#96). It blocks the use in production, not the tests of any AC.
- The owner ordered the development of the approved prototype without stops (2026-12-30), so this spec is implemented while it is in review: its approval comes with the pull request that brings it (blocks no AC).
- Decided here: 8 photos and 10 MB are technical limits, to protect the server, and not of a plan (none is defined).
- Nothing prevents a photo with people: the warning (AC-2) and the removal (AC-9) are what there is. Who sees one reports it through the support, and the photo is taken out by the clinic or, in the database and in the storage, by who runs Favo.
- Making the images takes memory, and the server of ADR-029 has 1 GB: one at a time in the whole API.
- Who has a signed address can open the photo for up to 1 hour without signing in. Accepted: it is a photo of a room offered to every psychologist of Favo.
- The backup of the files is not the one of the database: a restore may bring back a photo whose file no longer exists, which AC-14 covers.

## Implementation

Tests: photos = `apps/api/test/photos.e2e-spec.ts`; schema = `packages/shared/src/photos.test.ts`; clinic = `apps/web/src/pages/clinic/Photos.test.tsx`; rooms = `apps/web/src/pages/rooms/Photos.test.tsx`. The driver of the storage: `apps/api/src/storage/storage.module.spec.ts`.

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | photos and clinic · AC-1 | ✅ |
| AC-2 | clinic · AC-2 | ✅ |
| AC-3 | clinic · AC-3 | ✅ |
| AC-4 | schema and clinic · AC-4 | ✅ |
| AC-5 | photos · AC-5 | ✅ |
| AC-6 | photos · AC-6 | ✅ |
| AC-7 | photos and clinic · AC-7 | ✅ |
| AC-8 | photos and clinic · AC-8 | ✅ |
| AC-9 | photos and clinic · AC-9 | ✅ |
| AC-10 | photos, schema and clinic · AC-10 | ✅ |
| AC-11 | photos and rooms · AC-11 | ✅ |
| AC-12 | photos and rooms · AC-12 | ✅ |
| AC-13 | schema · AC-13 | ✅ |
| AC-14 | rooms · AC-14 | ✅ |
| AC-15 | photos and rooms · AC-15 | ✅ |
| AC-16 | photos · AC-16 | ✅ |
| AC-17 | photos · AC-17 | ✅ |
| AC-18 | photos · AC-18 | ✅ |
| AC-19 | photos and clinic · AC-19 | ✅ |
| AC-20 | photos · AC-20 | ✅ |
| AC-21 | Looked at in Chrome, at 1440, 390 and 360 px, with 8 photos of the place, 8 of the room and names of 40 characters | ✅ |

Decided while implementing:

- Only the driver of the disk exists, and the API does not start with it when `NODE_ENV` is `production`: the private bucket of ADR-031 comes with the deploy (#96), after the acceptance.
- The images are stored in WebP. A small photo keeps its size.
- In the same half hour a photo has the same address, so the browser does not download it again at each reading: an address is good for 30 minutes to 1 hour. When one is over, the page asks for the data again by itself.
- `/api/rooms` brings at most one photo of each room, the one it shows. Each photo of the search says if it is of the room or of the place (`of`), for its alternative text.
- The photos of a new place wait, as the ones of a new room, until it is saved. Of what already exists, each photo and each name is stored at once, without "Salvar"; the name, when the field is left.
- The progress of each photo is "Na fila" and "Enviando...", without a percentage. While one is on its way, "Salvar" waits.
- Leaving while photos are on their way asks first, and the ones still waiting do not go. A photo that failed also asks when leaving, and saving says that it did not go.
- Each clinic sends at most 2 photos at the same moment, and all of them together 12, since each one stays in the memory of the server until it is stored. The others are refused before they are read, with "Há muitas fotos sendo enviadas. Tente novamente em instantes.".
- Of more photos than what fits, the first ones go, and the screen says how many stayed out.
- Nothing is refused only by the name of the file. In the browser, a file of another type or over 10 MB is refused before it is sent.
- On the page of a room the large photo is shown whole, also a tall one; the small ones fill their space. A room without any photo has no gallery.
- Removing deletes the record first and then the files: if the storage fails there, what stays is a file no address opens, said in the log by its random key.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`
