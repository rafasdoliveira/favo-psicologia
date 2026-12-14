# Current state

What is in transition, pending or different from what was agreed, by topic. Read the topic's item before starting a task on it (AGENTS.md, "References").

Rules for this file:

- Short: one to three lines per item, pointing to the spec, the ADR or the issue instead of repeating the content
- Only what the code does not show by itself: a mock in place of an endpoint that does not exist yet, a rule that differs from the specification, a half-done migration
- A resolved item leaves this file in the same PR that resolves it

## Frontend brought from the prototype

- `apps/web` is the prototype's frontend: besides the sign-up screens of SPEC-001, it calls endpoints the new API does not have yet (`/api/auth/login`, `/api/atendimentos`, `/api/pacientes`...), so signing in does not work until SPEC-002. Each screen is adapted when its user story is implemented.
- It identifies the patient by the name text and shows the platform admin every anamnesis and patient: both go against the glossary and ADR-023 and are replaced with the patients and access rules of the new API.
- It keeps the session token in `localStorage` (`psycho:token`) until the authentication story (ADR-024).
- The code is in Portuguese (components, types, hooks) and is renamed to the glossary as each feature is rewritten.
- Lint: 13 oxlint warnings came with the code (accessibility labels, `setState` in effects, a hook dependency in `AuthContext.tsx`); tracked in #4. The build warns that the bundle is over 500 kB (no code splitting yet).
- `apps/web/index.html` loads the Inter font from Google Fonts, which sends the user's IP to Google; to be served by the app itself before production (LGPD).

## API and database

- `/api/auth` has sign-up and e-mail confirmation (SPEC-001); sign-in comes with SPEC-002, so a confirmed user cannot enter yet.
- The attempt limits (`RateLimiter`) count in the memory of the API: with more than one instance they move to a shared store (PostgreSQL or Redis), to be decided with the deploy.
- `pnpm dev` does not rebuild `packages/shared`: after changing it, run `pnpm --filter @favo/shared build` (or `pnpm install`), or the API and the web keep the old `dist`.
- The sign-up with a registered CRP points to a support ticket, which needs a signed-in user: a public support channel is pending before production (SPEC-001, risks).
- `/terms` and `/privacy` show a provisional text; the owner provides the final one, which also has to name Resend as an operator (LGPD), before production.

## Pending decisions

- ADRs 020-025 are proposed and await a team member's acceptance (ADR-012); `AGENTS.md` already follows them.
- The board (project 3) only has the Status field: Priority, Size, Estimate, Iteration, Start date and Target date still need to be created on it, so `board.mjs` only moves the columns for now.
- Deploy (AWS, probably) and the record retention policy (LGPD, CFP) still need an ADR.
