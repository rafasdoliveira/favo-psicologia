# SPEC-001 · Create an account and confirm the e-mail

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-14
- **Date:** 2026-12-14
- **User story:** US-001 (#11)
- **Issue:** #21
- **Type:** feat
- **Area:** `apps/api` (`auth`, `accounts`), `apps/web` (sign-up and e-mail confirmation screens)
- **Source:** conversation with the owner on 2026-12-14 (self-sign-up, CRP required, terms acceptance recorded, e-mails through Resend)
- **Related ADRs:** ADR-022, ADR-024, ADR-025

## Problem

A psychologist who finds favo-psicologia has no way to start using it: in the prototype `psycho` only the admin created users, by hand. The owner decided on 2026-12-14 that the SaaS has self-sign-up, so the psychologist must be able to create her own account, proving she controls the e-mail she gives, and the platform must know she is a registered professional (CRP) and that she accepted the terms of use and the privacy policy.

## Users

- **Visitor:** a psychologist without an account, on a computer or a phone, once.
- **Psychologist with an account not yet confirmed:** opens the confirmation e-mail or asks for a new one.

## Contracts and integrations

The routes below are created by this spec in `apps/api` (they do not exist yet; the API only has `GET /health`). The request and response types go to `packages/shared`.

| Method | Path | Use |
| ------ | ---- | --- |
| POST | `/api/auth/sign-up` | Creates the user and her account and sends the confirmation e-mail |
| POST | `/api/auth/confirm-email` | Confirms the e-mail with the token of the link |
| POST | `/api/auth/resend-confirmation` | Sends a new confirmation link |
| — | Resend (e-mail API) | Sends the e-mails (ADR-025); Mailpit replaces it locally and in the e2e tests |

Web routes: `/sign-up` (form), `/confirm-email?token=<token>` (link of the e-mail), `/resend-confirmation` (form), `/terms` and `/privacy` (provisional pages).

## Acceptance criteria

Interface texts in pt-BR, as they must appear. `{email}` is the address typed, normalized as in AC-10.

**Main path**

- **AC-1** · Given a visitor on `/sign-up`, when she fills in name, CRP, e-mail and password, checks "Li e aceito os Termos de Uso e a Política de Privacidade" and sends the form, then the API answers `201`, and the screen shows "Enviamos um link de confirmação para {email}. Abra o e-mail para ativar sua conta.".
- **AC-2** · Given the sign-up of AC-1, when it is stored, then there is a user with the name, the normalized e-mail, the CRP, the password stored only as a hash (argon2id), the e-mail not confirmed, the date and time of the terms acceptance and the terms version `2026-12-14`; and an account (practice) named after the user, with the user as its `owner` (ADR-022).
- **AC-3** · Given the sign-up of AC-1, when it is stored, then one e-mail goes to {email} with the subject "Confirme seu e-mail no Favo" and a link to `/confirm-email?token=<token>`, valid for 24 hours; the token is stored only as a hash.
- **AC-4** · Given a valid link not used yet, when the psychologist opens it, then her e-mail becomes confirmed, the link stops working, and the screen shows "E-mail confirmado. Agora você já pode entrar." with a button "Entrar".

**Confirmation link**

- **AC-5** · Given a link older than 24 hours, when it is opened, then the e-mail is not confirmed and the screen shows "Este link expirou. Peça um novo link de confirmação." with a button "Enviar novo link" that leads to `/resend-confirmation`.
- **AC-6** · Given a link already used, or with a token that does not exist, when it is opened, then nothing changes and the screen shows "Este link não é válido. Se você já confirmou seu e-mail, é só entrar.".
- **AC-7** · Given `/resend-confirmation`, when an e-mail is sent, then the screen always shows "Se houver uma conta aguardando confirmação para {email}, enviamos um novo link." and, only if that e-mail belongs to an unconfirmed user, a new link (AC-3) is sent and every earlier link of that user stops working.

**Errors and edges**

- **AC-8** · Given an e-mail that already belongs to a user, when the sign-up is sent with it, then no user or account is created, the screen shows the same message of AC-1, and the existing user receives instead the e-mail "Alguém tentou criar uma conta com seu e-mail" (if confirmed) or a new confirmation link (if not confirmed).
- **AC-9** · Given a CRP already registered by another user, the same number with or without leading zeros (`06/470` and `06/000470`), when the sign-up is sent, then the API answers `409`, nothing is created, and the screen shows under the CRP field "Não foi possível concluir o cadastro com este CRP. Abra um chamado para o suporte do Favo.", without saying that the CRP is registered; the CRP is stored as typed, leading zeros included.
- **AC-10** · Given an e-mail typed as " Ana.Souza@Exemplo.com ", when the sign-up is sent, then it is stored and compared as "ana.souza@exemplo.com", so the same address with other capitals or spaces counts as already registered (AC-8).
- **AC-11** · Given the form with invalid data, when it is sent, then nothing is created, the API answers `400`, and the screen shows under each field, keeping what was typed except the password:
  - name with fewer than 3 characters after removing the spaces at the start and the end: "Informe seu nome completo.";
  - CRP outside the format two digits of the region from 01 to 24, a slash and 4 to 6 digits (e.g. `06/123456`): "Informe o CRP no formato 00/000000.";
  - e-mail invalid: "Informe um e-mail válido.";
  - password with fewer than 8 or more than 128 characters, or without at least one uppercase letter, one lowercase letter, one digit and one special character (any character that is not a letter, a digit or a space, e.g. `! @ # $ % & *`): "A senha deve ter de 8 a 128 caracteres, com letra maiúscula, letra minúscula, número e caractere especial.";
  - terms not accepted: "Para criar a conta, aceite os Termos de Uso e a Política de Privacidade.".
- **AC-12** · Given an IP that already made 5 sign-ups or resend requests in the last 15 minutes, when it makes another, then the API answers `429` and the screen shows "Muitas tentativas. Tente novamente em alguns minutos.".
- **AC-13** · Given the e-mail service failing when the sign-up is stored, when the visitor sends the form, then the user and the account are created, the screen shows the message of AC-1, the server log records the failure without the e-mail address, and a later request on `/resend-confirmation` sends the link.
- **AC-14** · Given any of these routes, when it answers, then no response carries the password, its hash or the confirmation token, and no log line carries the password, the token, the CRP or the e-mail address.

## Out of scope

- Signing in and out, the session, the limit of sign-in attempts and the deactivated account: SPEC-002 of this story.
- Resetting a forgotten password: SPEC-003 of this story.
- The final text of the terms of use and the privacy policy: the owner provides it before production; until then `/terms` and `/privacy` show a provisional text.
- Checking the CRP with the regional council (there is no official public API), invitations to a clinic and accounts with more than one person.
- Deleting unconfirmed accounts after some time.

## Risks and questions

- Decided on 2026-12-14: CRP required, checked only by format; terms acceptance recorded with date and version; e-mails through Resend (ADR-025).
- Decided on 2026-12-14: the password has 8 to 128 characters with at least one uppercase letter, one lowercase letter, one digit and one special character (AC-11).
- Decided on 2026-12-14, with the approval of the spec as written: CRP regions 01 to 24 (AC-11).
- Decided by the owner on 2026-12-14: a CRP already registered is rejected without saying so, pointing to the support (AC-9). Leading zeros only pad the same registration (CRP-SP writes `06/000470`, CRP-RS pads to five digits), so the CRP is compared without them and stored as typed.
- The CRP is checked before the e-mail, so a CRP already registered answers `409` even when the e-mail is registered too; checked the other way, sending a known CRP would tell which e-mails have an account, against AC-8.
- A person without an account cannot open a support ticket (US-007 needs a signed-in user), so the message of AC-9 needs a public support channel (an e-mail or a form) before production.
- The CRP-SP writes secondary registrations with the suffix `-IS` (e.g. `06/000470-IS`), which the format of AC-11 does not accept; to decide with the owner.
- The sender address of the e-mails and the domain verified in Resend are not set yet; locally Mailpit captures every e-mail (blocks the production use of AC-3, not the tests).

## Pending on other teams

- The owner: the Resend account, the sender domain verified there and the API key, set in the deploy environment (not in the repository).

## Implementation

Branch `21-create-an-account-and-confirm-the-email` (#21).

| Criterion | Test | Status |
| --------- | ---- | ------ |
| AC-1 | `apps/api/test/sign-up.e2e-spec.ts` · AC-1; `apps/web/src/pages/SignUpPage.test.tsx` · AC-1 (2) | ✅ |
| AC-2 | `sign-up.e2e-spec.ts` · AC-2 | ✅ |
| AC-3 | `sign-up.e2e-spec.ts` · AC-3 | ✅ |
| AC-4 | `sign-up.e2e-spec.ts` · AC-4; `ConfirmEmailPage.test.tsx` · AC-4 (2) | ✅ |
| AC-5 | `sign-up.e2e-spec.ts` · AC-5; `ConfirmEmailPage.test.tsx` · AC-5 (2) | ✅ |
| AC-6 | `sign-up.e2e-spec.ts` · AC-6 (2); `ConfirmEmailPage.test.tsx` · AC-6 (2) | ✅ |
| AC-7 | `sign-up.e2e-spec.ts` · AC-7 (4, one with concurrent resends); `ResendConfirmationPage.test.tsx` · AC-7; `apps/api/src/auth/sign-up.service.spec.ts` · AC-7 (2) | ✅ |
| AC-8 | `sign-up.e2e-spec.ts` · AC-8 (2) | ✅ |
| AC-9 | `auth.test.ts` · AC-9; `sign-up.e2e-spec.ts` · AC-9 (3); `SignUpPage.test.tsx` · AC-9 | ✅ |
| AC-10 | `packages/shared/src/auth.test.ts` · AC-10 (2); `sign-up.e2e-spec.ts` · AC-10 (2) | ✅ |
| AC-11 | `auth.test.ts` · AC-11; `sign-up.e2e-spec.ts` · AC-11; `SignUpPage.test.tsx` · AC-11 (2) | ✅ |
| AC-12 | `sign-up.e2e-spec.ts` · AC-12; `SignUpPage.test.tsx` · AC-12; `ResendConfirmationPage.test.tsx` · AC-12 | ✅ |
| AC-13 | `sign-up.e2e-spec.ts` · AC-13 (2) | ✅ |
| AC-14 | `sign-up.e2e-spec.ts` · AC-14 (3, one per route); `sign-up.service.spec.ts` · AC-14 | ✅ |

Manual check on 2026-12-14: with the API built and the web dev server, a sign-up through the `/api` proxy delivered the e-mail to Mailpit and its link confirmed the e-mail; the API log had no e-mail address.

Fix #29 (2026-12-14): `/resend-confirmation` answers before looking up the e-mail and issues the link in the background, so its time and status are the same with or without an account waiting for confirmation (AC-7); proven by `apps/api/src/auth/sign-up.service.spec.ts` · AC-7 (2) and AC-14.
