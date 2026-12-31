# Current state

What is in transition, pending or different from what was agreed, by topic. Read the topic's item before starting a task on it (AGENTS.md, "References").

Rules for this file:

- Short: one to three lines per item, pointing to the spec, the ADR or the issue instead of repeating the content
- Only what the code does not show by itself: a mock in place of an endpoint that does not exist yet, a rule that differs from the specification, a half-done migration
- A resolved item leaves this file in the same PR that resolves it

## Frontend brought from the prototype

- `apps/web` came from the prototype; every screen now uses the new API (SPEC-001 to SPEC-027 and SPEC-029 to SPEC-036), inside the dashboard, which sends a psychologist from `/` to `/home` and a platform admin to `/admin/accounts`. A path under one of the addresses of the menu (e.g. `/patients`) that matches none of their routes shows an empty panel.
- The prototype's "Novo registro" and "Atendimentos" tabs, which mixed schedule and payment, were replaced by `/schedule` (SPEC-005); each appointment has its fee and payment (SPEC-007), and the totals and the filter by payment are in `/finances` and in the page of the patient (SPEC-008).
- The anamnesis is filled in from the patient's page (SPEC-009), in the child and adolescent model or in the adult one, chosen when it starts (SPEC-019), and, once finished, corrected with its versions kept, and printed (SPEC-010). The browser's back button leaves it without asking, losing the section being typed or, in a correction, everything typed (SPEC-009, risks); so does a session ended in another tab (#56). A psychologist still has to validate the adult model, before production (#177); from then on the questions of a model do not change. The wrong model, once saved, is corrected only in the database.
- The progress notes are written and read from the patient's page and from a session that started (SPEC-011), and corrected with their versions kept (SPEC-012). One written for the wrong patient cannot be moved or taken out: to be decided with the retention policy, before production (SPEC-012, risks). The back button and a session ended in another tab lose the text being typed, as in the anamnesis.
- The care (SPEC-025), the psychological documents (SPEC-026) and the copy of the whole record (SPEC-027) are implemented while their specs are in review: the approval comes with the pull request. Their pages are tabs of the page of the patient and their short forms are drawers (SPEC-022); the documents, a clinical text, are written in a page of their own.
- The texts of the documents have to be validated by a psychologist against Resolution CFP 6/2019 before production, with the adult anamnesis (#177). There are no files: the signed protocol, attachments and a digital signature wait for the storage, decided with the deploy (SPEC-026, out of scope).
- A patient becomes inactive only by closing the care, and active by resuming it (SPEC-025); `PATCH /api/patients/:id/status` still exists in the API, without a screen.
- The support tickets are opened, followed and replied to in `/support` (SPEC-013), and answered and closed by the platform admin in `/admin/tickets` (SPEC-015); both sides see each ticket as a history, and who opened it can add a message, close it and link a new one to it (SPEC-024, implemented while in review: the approval comes with the pull request). The tickets closed before SPEC-024 have no date of closing. Nobody is warned by e-mail of a new ticket or of an answer: the admin has to look at the list. What is done with a ticket that carries patient data goes with the retention policy (SPEC-013, risks).
- The receipts of `/finances` only prepare a file for Carnê-Leão (SPEC-029): it was built from the published layout and never tried in the real system, which needs the gov.br account of a psychologist. Try one line with "Analisar Arquivo" before announcing it.
- The new look (SPEC-020) changed colors, font, controls, menus and the pages before signing in; the inside of each area keeps its layout until its own story, as listed in "Planned" of `docs/agents/design.md`.
- Lint: 2 oxlint warnings came with the code (an accessibility one in `components/ui`, a constant expression in a test); tracked in #4. The build warns that the bundle is over 500 kB (no code splitting yet).

## API and database

- `/api/auth` has sign-up, e-mail confirmation, sign-in, refresh, sign-out, forgot and reset password (SPEC-001 to SPEC-003); every other route requires the access token (`AccessTokenGuard`). The platform admin is created in the database (`docs/platform-admin.md`) and has no account; there is no two-factor authentication, by the owner's decision (SPEC-014).
- An account sees patients, sublets rooms or both (SPEC-032, implemented while in review). The place, the rooms and the renters are registered in `/clinic` (SPEC-033, also in review) and rented there (SPEC-034, also in review); who sees patients finds them in `/rooms`, sends a request and follows the own rentals (SPEC-035, also in review: nobody is told by e-mail of a request or of its answer). The photos of the place and of the rooms (SPEC-036, also in review) are kept on the disk, for development and tests only: with `NODE_ENV=production` the API does not start until there is the driver of the bucket (ADR-031, proposed, #96). A route needs `seesPatients` unless it says otherwise with `@Needs()`, and while it is off no reminder goes out.
- A missed session keeps its fee in `fee_before_missed` while it is not charged, to give it back when that is undone (SPEC-025): whatever else changes the fee of an appointment has to look at `missed` first.
- The name of an account is written by the sign-up and by `PUT /api/account` (SPEC-018), always with its `search_key` (SPEC-017, AC-5): whatever else renames an account must write the key too, or the admin will not find it by the new name.
- A CRP, a CPF or CNPJ of who only sublets, or an e-mail typed wrong is corrected in the database by who answers the support ticket (SPEC-018, AC-2); a CRP is changed together with its `crp_key`.
- The web app and the API must be on the same site in production (e.g. `app.<domain>` and `api.<domain>`, never two `*.vercel.app` hosts): the refresh cookie is `SameSite=Strict`. ADR-029 (proposed) puts both on one address.
- Browsers without `navigator.locks` (Safari before 15.4) can refresh two tabs at once, which ends the session by the reuse rule (SPEC-002, AC-6); the person signs in again.
- After a sign-out, a password reset or a password change, the access token already issued keeps working until it expires (at most 15 minutes, ADR-024).
- `Referrer-Policy: no-referrer` comes from the `<meta>` of `index.html` and the Vite dev and preview servers; in production Caddy sends it (ADR-029, proposed; SPEC-003, AC-10).
- The API needs `JWT_SECRET` (see `.env.example`) and refuses to start when it is missing or blank; the e2e tests set a fake one in `apps/api/test/support/env.ts`.
- The attempt limits (`RateLimiter`) count in the memory of the API: with more than one instance they move to PostgreSQL (#103; ADR-029, proposed, starts with one).
- The reminders (SPEC-031) go out from the API itself, every 5 minutes, claimed in the database, so more than one instance is safe; while the API is down nothing is sent. They only go out with `REMINDERS_ENABLED=true`, off by default. They greet the patient by the first name, an exception to ADR-025 that waits for ADR-030 (proposed): keep that variable off in production until it is accepted and the privacy policy names them (#100).
- The sign-up with a registered CRP points to a support ticket, which needs a signed-in user: a public support channel is pending before production (SPEC-001, risks).
- `/terms` and `/privacy` show a provisional text; the owner provides the final one, which also has to name Resend as an operator (LGPD), before production. A draft of the terms, not in force, is in `docs/legal/terms-of-use-draft.md`, with what the lawyer and the owner still have to answer.

## Pending decisions

- The deploy is proposed in ADR-029, waiting for a team member to accept it; nothing of it exists yet.
- The record retention policy (LGPD, CFP) still needs an ADR (#98).
