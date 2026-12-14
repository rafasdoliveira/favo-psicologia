# SPEC-003 · Reset a forgotten password

- **Status:** draft
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-14
- **User story:** US-001 (#11)
- **Issue:** —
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

- The durations and limits (link of 1 hour; 5 requests per IP in 15 minutes; 3 links per e-mail per hour) are proposals following SPEC-001 and SPEC-002; to confirm with the owner (they change the numbers of AC-2, AC-6 and AC-9, not the behavior).
- Confirming the e-mail on reset (AC-3) is safe because the link proves control of the address; it lets a person whose confirmation link expired get in through "Esqueci minha senha".
- AC-10 depends on how the web app is served; with the Vite dev server it is checked on the page's `<meta name="referrer">`, and in production the header comes with the deploy (ADR pending).
