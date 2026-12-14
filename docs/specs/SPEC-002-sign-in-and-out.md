# SPEC-002 · Sign in and out

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-14
- **Date:** 2026-12-14
- **User story:** US-001 (#11)
- **Issue:** #24
- **Type:** feat
- **Area:** `apps/api` (`auth`), `apps/web` (sign-in screen, session and protected routes)
- **Source:** US-001 (#11); conversation with the owner on 2026-12-14
- **Related ADRs:** ADR-022, ADR-023, ADR-024

## Problem

A psychologist with a confirmed account (SPEC-001) still cannot use the system: there is no way to sign in, keep the session while she works or end it. In the prototype `psycho` the session was a 7-day token in the browser's `localStorage`, with no way to end it from the server and no limit on attempts; ADR-024 replaces that, because the system holds health data.

## Users

- **Psychologist with a confirmed account:** signs in daily, on a computer or a phone, sometimes on a shared computer at a clinic.
- **Psychologist with an unconfirmed or deactivated account:** tries to sign in and needs to know what to do.

## Contracts and integrations

The routes below are created by this spec in `apps/api`; the types go to `packages/shared`. SPEC-001 creates the users and the e-mail confirmation.

| Method | Path | Use |
| ------ | ---- | --- |
| POST | `/api/auth/sign-in` | Checks e-mail and password; returns the access token and sets the refresh cookie |
| POST | `/api/auth/refresh` | Exchanges the refresh cookie for a new access token and a new refresh cookie |
| POST | `/api/auth/sign-out` | Ends the session of the refresh cookie |
| GET | `/api/auth/me` | The signed-in user and her account |

Web routes: `/sign-in`; every other route except `/sign-up`, `/confirm-email`, `/resend-confirmation`, `/terms` and `/privacy` requires a session.

## Acceptance criteria

Interface texts in pt-BR, as they must appear. The e-mail is normalized as in SPEC-001 (AC-10). Durations: access token 15 minutes; the session ends after 12 hours without use and, in any case, 30 days after the sign-in.

**Main path**

- **AC-1** · Given a user with a confirmed e-mail and an active account on `/sign-in`, when she sends her e-mail and password, then the API answers `200` with an access token, sets the refresh cookie (`HttpOnly`, `Secure`, `SameSite=Strict`, restricted to `/api/auth`), and the web app opens `/` showing her name.
- **AC-2** · Given a signed-in user, when the web app calls `GET /api/auth/me` with the access token, then the API answers `200` with her id, name and e-mail and the id and name of her account, and never the password hash or a token.
- **AC-3** · Given a signed-in user, when she reloads the page or opens the system in another tab, then the web app gets a new access token through `POST /api/auth/refresh` without asking for the password, and the access token is never written to `localStorage`, `sessionStorage` or a cookie readable by scripts.
- **AC-4** · Given an access token older than 15 minutes and a valid session, when the web app makes a request and gets `401`, then it calls `POST /api/auth/refresh` once, repeats the request with the new access token, and the user notices nothing.

**Session**

- **AC-5** · Given a refresh, when it succeeds, then the API returns a new refresh cookie and the previous refresh token stops working.
- **AC-6** · Given a refresh token already replaced by AC-5, when it is used again, then the API answers `401` and ends the whole session it belongs to, so the newest refresh token of that session stops working too.
- **AC-7** · Given a session without a refresh for 12 hours, or started 30 days ago, when the web app tries a refresh, then the API answers `401` and the web app opens `/sign-in` with "Sua sessão expirou. Entre novamente.".
- **AC-8** · Given a signed-in user, when she chooses "Sair", then the API ends the session and clears the refresh cookie, the web app forgets the access token and opens `/sign-in` with "Você saiu da sua conta.", and that refresh token no longer works.
- **AC-9** · Given no session, when someone opens a route that requires one (e.g. `/patients`), then the web app opens `/sign-in?next=/patients` and, after the sign-in, opens `/patients`; a `next` that is not a path of the web app itself (e.g. `https://example.com` or `//example.com`) is ignored and leads to `/`.

**Errors and edges**

- **AC-10** · Given an e-mail that does not exist, or a wrong password, when the sign-in is sent, then the API answers `401` and the screen shows "E-mail ou senha incorretos." in both cases, keeping the e-mail typed and clearing the password.
- **AC-11** · Given 5 failed sign-ins for the same e-mail in the last 15 minutes, when another sign-in is sent for that e-mail, even with the right password, then the API answers `429` and the screen shows "Muitas tentativas. Tente novamente em 15 minutos." until 15 minutes have passed since the fifth failure; the same happens after 20 failed sign-ins from the same IP in 15 minutes.
- **AC-12** · Given a user whose e-mail is not confirmed, when she sends the right e-mail and password, then the API answers `403`, no session is created, and the screen shows "Confirme seu e-mail para entrar." with a link "Enviar novo link" to `/resend-confirmation`.
- **AC-13** · Given a deactivated user or account, when she sends the right e-mail and password, then the API answers `403`, no session is created, and the screen shows "Sua conta está desativada. Para saber mais, fale com o suporte do Favo.".
- **AC-14** · Given a signed-in user whose account is deactivated, when the web app next tries a refresh, then the API answers `401`, every session of that user ends, and the web app opens `/sign-in`; requests with an access token issued before the deactivation keep working for at most 15 minutes.
- **AC-15** · Given the form with the e-mail or the password empty, when it is sent, then no request is made and the screen shows "Informe seu e-mail e sua senha.".
- **AC-16** · Given any of these routes, when it answers or logs, then the refresh token is stored only as a hash, and no response other than the sign-in and the refresh carries a token, and no log line carries the password, a token or the e-mail address.

## Out of scope

- Creating the account and confirming the e-mail: SPEC-001 of this story.
- Resetting a forgotten password: SPEC-003 of this story.
- Deactivating an account, which the platform admin does (US-008); this spec only covers what happens to the person.
- "Sign out of every device", the list of active sessions, "keep me signed in", two-factor authentication and sign-in with Google.
- The platform admin's sign-in and routes (US-008).

## Risks and questions

- Decided on 2026-12-14, with the approval of the spec as written: access token 15 minutes, session ending after 12 hours without use and 30 days in all, and limits of 5 failed sign-ins per e-mail and 20 per IP in 15 minutes (AC-4, AC-7, AC-11).
- The deactivated account message (AC-13) does not name a support contact, because a deactivated person cannot open a ticket (US-007) and there is no support e-mail yet; approved on 2026-12-14 without a contact, which a later change adds when there is one.
- `Secure` cookies need HTTPS; locally the web dev server proxies `/api` on the same origin, and browsers accept `Secure` cookies on `localhost`.

## Implementation

Branch `24-sign-in-and-out` (#24), stacked on the SPEC-001 branch.

| Criterion | Test | Status |
| --------- | ---- | ------ |
| AC-1 | `apps/api/test/session.e2e-spec.ts` · AC-1; `apps/web/src/App.test.tsx` · AC-1 | ✅ |
| AC-2 | `session.e2e-spec.ts` · AC-2 (2, one refusing a token of another type) | ✅ |
| AC-3 | `session.e2e-spec.ts` · AC-3; `App.test.tsx` · AC-3; `apps/web/src/lib/session.test.ts` · AC-3 | ✅ |
| AC-4 | `session.e2e-spec.ts` · AC-4; `session.test.ts` · AC-4 (2) | ✅ |
| AC-5 | `session.e2e-spec.ts` · AC-5 | ✅ |
| AC-6 | `session.e2e-spec.ts` · AC-6 | ✅ |
| AC-7 | `session.e2e-spec.ts` · AC-7 (4); `App.test.tsx` · AC-7 (2); `session.test.ts` · AC-7 | ✅ |
| AC-8 | `session.e2e-spec.ts` · AC-8; `App.test.tsx` · AC-8 (2, one with the sign-out failing) | ✅ |
| AC-9 | `App.test.tsx` · AC-9 (7) | ✅ |
| AC-10 | `session.e2e-spec.ts` · AC-10 (2); `App.test.tsx` · AC-10 | ✅ |
| AC-11 | `apps/api/src/auth/sign-in-attempts.spec.ts` · AC-11 (5); `session.e2e-spec.ts` · AC-11 (3, one with simultaneous attempts); `App.test.tsx` · AC-11 | ✅ |
| AC-12 | `session.e2e-spec.ts` · AC-12; `App.test.tsx` · AC-12 | ✅ |
| AC-13 | `session.e2e-spec.ts` · AC-13 (2); `App.test.tsx` · AC-13 | ✅ |
| AC-14 | `session.e2e-spec.ts` · AC-14 (2); `App.test.tsx` · AC-14 | ✅ |
| AC-15 | `packages/shared/src/session.test.ts` · AC-15; `session.e2e-spec.ts` · AC-15; `App.test.tsx` · AC-15 | ✅ |
| AC-16 | `session.e2e-spec.ts` · AC-16 (4) | ✅ |

Notes:

- Two tabs share the refresh cookie, so the web app refreshes one tab at a time (`navigator.locks`); otherwise the second would send a replaced token and end the session (AC-6).
- Each sign-in is counted before the password check and taken back when it is right, so simultaneous attempts cannot pass the limit of AC-11.
- A sign-out that the API could not complete keeps the session and says so, instead of only leaving the screen (AC-8).
- The AC-8 tests click the real "Sair" of the prototype's sidebar, inside a stand-in dashboard. Manual check on 2026-12-14, with the built API and the Vite dev server: sign-up, confirmation, sign-in, refresh with the cookie, `me` and sign-out worked through the `/api` proxy, and the API log had no e-mail address.
