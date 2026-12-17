# Current state

What is in transition, pending or different from what was agreed, by topic. Read the topic's item before starting a task on it (AGENTS.md, "References").

Rules for this file:

- Short: one to three lines per item, pointing to the spec, the ADR or the issue instead of repeating the content
- Only what the code does not show by itself: a mock in place of an endpoint that does not exist yet, a rule that differs from the specification, a half-done migration
- A resolved item leaves this file in the same PR that resolves it

## Frontend brought from the prototype

- `apps/web` is the prototype's frontend: the sign-up, sign-in, patient, schedule, finances, anamnesis, progress note and support screens use the new API (SPEC-001, SPEC-002, SPEC-004, SPEC-005, SPEC-008 to SPEC-013; `/patients`, `/schedule`, `/finances` and `/support`, inside the dashboard, which sends a psychologist from `/` to `/schedule`), but the tabs of the platform admin, which nobody reaches, still call endpoints the API does not have (`/api/suporte`, `/api/admin/atendimentos` and others). Each screen is adapted when its user story is implemented. A path under `/patients`, `/schedule` or `/support` that matches none of their routes shows an empty panel.
- The prototype's "Novo registro" and "Atendimentos" tabs, which mixed schedule and payment, were replaced by `/schedule` (SPEC-005); each appointment has its fee and payment (SPEC-007), and the totals and the filter by payment are in `/finances` and in the page of the patient (SPEC-008).
- The patient pickers of the schedule (form and filter) and of the finances (filter) load only the first 100 patients; a search picker is #40.
- `AdminPacientes` and `AdminAnamneses` would show the platform admin every patient and anamnesis, which goes against ADR-023; nobody reaches them (`isAdmin` is always false) and US-008 removes them, with the prototype's questions in `apps/web/src/types/anamnese.ts`.
- The anamnesis is filled in from the patient's page (SPEC-009) and, once finished, corrected with its versions kept, and printed (SPEC-010). The browser's back button leaves it without asking, losing the section being typed or, in a correction, everything typed (SPEC-009, risks); so does a session ended in another tab (#56).
- The progress notes are written and read from the patient's page and from a session that started (SPEC-011), and corrected with their versions kept (SPEC-012). One written for the wrong patient cannot be moved or taken out: to be decided with the retention policy, before production (SPEC-012, risks). The back button and a session ended in another tab lose the text being typed, as in the anamnesis.
- The support tickets are opened, followed and replied to in `/support` (SPEC-013), but nobody can answer or close one from the system until US-008, which has to reach production together. What is done with a ticket that carries patient data goes with the retention policy (SPEC-013, risks).
- The code is in Portuguese (components, types, hooks) and is renamed to the glossary as each feature is rewritten.
- Lint: 8 oxlint warnings came with the code (accessibility labels, an incompatible library, a constant expression in a test); tracked in #4. The build warns that the bundle is over 500 kB (no code splitting yet).
- The Inter font is no longer loaded (Google Fonts left `index.html` for SPEC-003, AC-10): the screens use the system font unless Inter is installed. Serving it from the app itself is pending.

## API and database

- `/api/auth` has sign-up, e-mail confirmation, sign-in, refresh, sign-out, forgot and reset password (SPEC-001 to SPEC-003); every other route requires the access token (`AccessTokenGuard`). The platform admin role does not exist yet (US-008), so `isAdmin` is always false in the web.
- The web app and the API must be on the same site in production (e.g. `app.<domain>` and `api.<domain>`, never two `*.vercel.app` hosts): the refresh cookie is `SameSite=Strict`. To be part of the deploy ADR.
- Browsers without `navigator.locks` (Safari before 15.4) can refresh two tabs at once, which ends the session by the reuse rule (SPEC-002, AC-6); the person signs in again.
- `sessions` and `refresh_tokens` are never cleaned up; a periodic removal of ended and expired sessions is pending.
- After a sign-out or a password reset, the access token already issued keeps working until it expires (at most 15 minutes, ADR-024).
- `Referrer-Policy: no-referrer` comes from the `<meta>` of `index.html` and the Vite dev and preview servers; in production the header comes with the deploy (SPEC-003, AC-10).
- The API needs `JWT_SECRET` (see `.env.example`) and refuses to start when it is missing or blank; the e2e tests set a fake one in `apps/api/test/support/env.ts`.
- The attempt limits (`RateLimiter`) count in the memory of the API: with more than one instance they move to a shared store (PostgreSQL or Redis), to be decided with the deploy.
- `pnpm dev` does not rebuild `packages/shared`: after changing it, run `pnpm --filter @favo/shared build` (or `pnpm install`), or the API and the web keep the old `dist`.
- The sign-up with a registered CRP points to a support ticket, which needs a signed-in user: a public support channel is pending before production (SPEC-001, risks).
- `/terms` and `/privacy` show a provisional text; the owner provides the final one, which also has to name Resend as an operator (LGPD), before production.

## Pending decisions

- ADRs 020-025 are proposed and await a team member's acceptance (ADR-012); `AGENTS.md` already follows them.
- The board (project 3) only has the Status field: Priority, Size, Estimate, Iteration, Start date and Target date still need to be created on it, so `board.mjs` only moves the columns for now.
- Deploy (AWS, probably) and the record retention policy (LGPD, CFP) still need an ADR.
