# SPEC-003 · Reset a forgotten password

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-14
- **Date:** 2026-12-14
- **User story:** US-001 (#11)
- **Issue:** #28
- **Type:** feat
- **Area:** `apps/api` (`auth`), `apps/web` (forgot-password and new-password screens)
- **Source:** US-001 (#11); conversation with the owner on 2026-12-14
- **Related ADRs:** ADR-024, ADR-025

## Problem

A psychologist who forgets her password has no way back into her account: in the prototype `psycho` only the admin could set a new password, and the platform admin of the SaaS does not manage passwords. Without a reset she loses access to her schedule and records until someone intervenes. The reset itself grants access to an account with health data, so it must prove control of the e-mail and end the sessions that may be in other hands.

## Users

- **Psychologist with an account:** forgot the password, on a computer or a phone; may be signed in on another device.

## Contracts and integrations

The routes below are created by this spec in `apps/api`; the types and messages go to `packages/shared`. The users, the e-mail confirmation and the password rule come from SPEC-001; the sessions from SPEC-002.

| Method | Path | Use |
| ------ | ---- | --- |
| POST | `/api/auth/forgot-password` | Sends the reset link to the e-mail, if it has an account |
| POST | `/api/auth/reset-password` | Sets the new password with the token of the link |

Web routes: `/forgot-password` (link "Esqueci minha senha" on `/sign-in`) and `/reset-password?token=<token>`.

## Acceptance criteria

Interface texts in pt-BR, as they must appear. The e-mail is normalized as in SPEC-001 (AC-10).

**Main path**

- **AC-1** · Given `/forgot-password`, when an e-mail is sent, then the API answers `200` and the screen always shows "Se houver uma conta com {email}, enviamos um link para criar uma nova senha.".
- **AC-2** · Given an e-mail that belongs to an active user, when it is sent on `/forgot-password`, then one e-mail goes to it with the subject "Crie uma nova senha no Favo" and a link to `/reset-password?token=<token>`, valid for 1 hour; the token is stored only as a hash, and every earlier reset link of that user stops working.
- **AC-3** · Given a valid reset link, when the psychologist types a new password twice and sends it, then the password changes, the link stops working, every session of that user ends (SPEC-002), the e-mail becomes confirmed if it was not, and the web app opens `/sign-in` with "Senha alterada. Entre com a nova senha.".
- **AC-4** · Given the password just changed (AC-3), when it happens, then an e-mail goes to the user with the subject "Sua senha do Favo foi alterada", saying when, and that if it was not her she should create a new password through "Esqueci minha senha".

**Errors and edges**

- **AC-5** · Given an e-mail without an account, or of a deactivated user or account, when it is sent on `/forgot-password`, then no e-mail is sent and the answer and its time are the same as in AC-1.
- **AC-6** · Given a reset link older than 1 hour, when it is opened or sent, then nothing changes and the screen shows "Este link expirou. Peça um novo link para criar sua senha." with a button "Pedir novo link" that leads to `/forgot-password`.
- **AC-7** · Given a reset link already used, voided by a newer one, or with a token that does not exist, when it is sent, then nothing changes and the screen shows "Este link não é válido. Peça um novo link para criar sua senha." with the button of AC-6.
- **AC-8** · Given the new password outside the rule of SPEC-001 (AC-11), or different in the two fields, when it is sent, then nothing changes, the link keeps working, the API answers `400`, and the screen shows under the field "A senha deve ter de 8 a 128 caracteres, com letra maiúscula, letra minúscula, número e caractere especial." or "As senhas não são iguais.", clearing both fields.
- **AC-9** · Given an IP that already made 5 requests on `/forgot-password` in the last 15 minutes, or an e-mail that already received 3 reset links in the last hour, when another request comes, then the API answers `429` and the screen shows "Muitas tentativas. Tente novamente em alguns minutos." (for the e-mail limit, the answer is the one of AC-1 and no e-mail is sent, so the limit does not reveal the account).
- **AC-10** · Given a valid reset link, when it is opened, then the page `/reset-password` does not send the token to any other site: it carries `Referrer-Policy: no-referrer` and loads no external resources.
- **AC-11** · Given any of these routes, when it answers or logs, then no response carries the password, its hash or the token, and no log line carries the password, the token or the e-mail address; a failure of the e-mail service is logged without the address and the answer stays the one of AC-1.

## Out of scope

- Changing the password while signed in (with the current password): a later story of account settings.
- Two-factor authentication, security questions and recovery by phone.
- Notifying sign-ins from new devices.

## Risks and questions

- Decided by the owner on 2026-12-14: link of 1 hour, 5 requests per IP in 15 minutes and 3 links per e-mail per hour (AC-2, AC-6, AC-9).
- Confirming the e-mail on reset (AC-3) is safe because the link proves control of the address; it lets a person whose confirmation link expired get in through "Esqueci minha senha".
- AC-10 depends on how the web app is served; with the Vite dev server it is checked on the page's `<meta name="referrer">`, and in production the header comes with the deploy (ADR pending).

## Implementation

Branch `28-reset-a-forgotten-password` (#28), stacked on the SPEC-002 branch.

| Criterion | Test | Status |
| --------- | ---- | ------ |
| AC-1 | `apps/api/test/password-reset.e2e-spec.ts` · AC-1; `packages/shared/src/password-reset.test.ts` · AC-1; `apps/web/src/pages/ForgotPasswordPage.test.tsx` · AC-1; `apps/web/src/App.test.tsx` · AC-1 | ✅ |
| AC-2 | `password-reset.e2e-spec.ts` · AC-2 (3) | ✅ |
| AC-3 | `password-reset.e2e-spec.ts` · AC-3 (4); `apps/web/src/pages/ResetPasswordPage.test.tsx` · AC-3; `App.test.tsx` · AC-3 | ✅ |
| AC-4 | `password-reset.e2e-spec.ts` · AC-4 | ✅ |
| AC-5 | `password-reset.e2e-spec.ts` · AC-5 (3); `apps/api/src/auth/password-reset.service.spec.ts` · AC-5 (2) | ✅ |
| AC-6 | `password-reset.e2e-spec.ts` · AC-6; `ResetPasswordPage.test.tsx` · AC-6 | ✅ |
| AC-7 | `password-reset.e2e-spec.ts` · AC-7 (5); `password-reset.test.ts` · AC-7; `ResetPasswordPage.test.tsx` · AC-7 (2) | ✅ |
| AC-8 | `password-reset.e2e-spec.ts` · AC-8 (3); `password-reset.test.ts` · AC-8 (2); `ResetPasswordPage.test.tsx` · AC-8 (3) | ✅ |
| AC-9 | `password-reset.e2e-spec.ts` · AC-9 (3, one with simultaneous requests); `ForgotPasswordPage.test.tsx` · AC-9 | ✅ |
| AC-10 | `apps/web/src/test/index-html.test.ts` · AC-10 (2) | ✅ |
| AC-11 | `password-reset.e2e-spec.ts` · AC-11 (2) | ✅ |

Notes:

- `/forgot-password` answers before looking up the e-mail and issues the link in the background, so its time and its status are the same with or without an account (AC-5); a failure there is logged with the error name only.
- An expired link (AC-6) shows its message when the new password is sent: the contract has no route to check a token, so the screen cannot know it on opening. A link without a token is refused on opening. With an expired link and a weak password, the password rule comes first (AC-8 is checked before the link).
- Not in the spec, decided by the agent and open to the owner: a user or account deactivated after the link was sent gets "Este link não é válido" (AC-7), as AC-5 sends no link to them.
- An expired link answers `410` and an invalid one `400`, both with `result`, as the confirmation link of SPEC-001. The route validates by hand instead of with `SchemaValidationPipe`, because a body without a token is an invalid link (AC-7) and not a field to fix.
- AC-3 ends every session at the next refresh; an access token already issued lasts up to 15 minutes (ADR-024).
- AC-10: `<meta name="referrer" content="no-referrer">` in `index.html` and the header on the Vite dev and preview servers; Google Fonts left `index.html`. The production header comes with the deploy.
- The "Senha alterada" notice is a toast (`notifySuccess`) shown before opening `/sign-in`, so a reload does not show it again (#129; it was a notice in the card, through the router state, until then).
- Manual check on 2026-12-14, with the built API, the Vite dev server and Mailpit: forgot, the link e-mail, reset, the notice e-mail with date and time, and sign-in with the new password worked through the `/api` proxy, `/reset-password` answered `Referrer-Policy: no-referrer`, and the API log had neither the e-mail nor the token.
