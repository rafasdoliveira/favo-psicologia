# ADR-025 · Send the system's e-mails through Resend, with Mailpit locally

- **Status:** accepted
- **Date:** 2026-12-14
- **Deciders:** project owner
- **Proposed by:** @rafasdoliveira
- **Accepted by:** @rafasdoliveira, 2026-12-17
- **Related:** SPEC-001, US-001 (#11), ADR-021, [C2 · Containers](../architecture/c2-containers.md)

## Context

Self-sign-up (US-001) needs the system to send e-mails: the confirmation link (SPEC-001) and, later, the password reset link. Until now favo-psicologia had no external system in use. These e-mails carry links that grant access to an account, so they must be delivered reliably and never be sent from a developer's machine to a real inbox by accident. The owner chose Resend on 2026-12-14; the deploy will probably be on AWS, but is not decided yet.

## Decision

- In production the API sends e-mails through Resend's HTTP API, with the key in an environment variable (`RESEND_API_KEY`) and the sender in `MAIL_FROM`, never in the repository.
- The sending is behind an interface of the API's `mail` module (`MailService.send`), so the rest of the code does not know the provider; a failure of the provider is logged without the recipient's address and does not undo what was saved (SPEC-001, AC-13).
- Locally the same interface sends through the HTTP API of Mailpit (a container in `docker-compose.yml`), which captures every e-mail and shows it in its web interface; with `MAIL_DRIVER=mailpit`, the default, the API never calls Resend. Both drivers use the `fetch` of Node, without an SMTP or SDK dependency.
- The e2e tests replace `MailService` with a fake that keeps the messages in memory, so they read the links without Mailpit running and CI needs no other container.
- E-mails carry no clinical data, nor patient names.

## Alternatives considered

- **Amazon SES:** fits the probable AWS deploy and is cheaper at volume, but needs the sandbox exit request and the AWS account before the first e-mail; Resend works with a domain verification only, while the deploy is not decided. The interface keeps SES as a later swap.
- **SMTP of a mailbox provider (Gmail, Outlook):** sending limits, weaker deliverability and a personal password in the configuration.
- **Sending from a self-hosted mail server:** deliverability and maintenance cost with no gain at this size.

## Consequences

- **We gain:** a simple HTTP integration for production, and tests that check the e-mails the API sends without touching the network.
- **We pay:** a second external system to watch (Resend), its free-tier limits and one more container locally; personal data (the recipient's e-mail address) is processed by Resend, which has to be listed in the privacy policy as an operator (LGPD).
- **Revisit when:** the deploy decision brings AWS and SES becomes cheaper or simpler, or the volume passes Resend's plan.
- **Rule in the code:** the `mail` module of `apps/api` (created with SPEC-001), `docker-compose.yml` (Mailpit), `.env.example` (`MAIL_DRIVER`, `MAILPIT_URL`, `RESEND_API_KEY`, `MAIL_FROM`), [C1](../architecture/c1-context.md) and [C2](../architecture/c2-containers.md).
