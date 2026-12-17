# ADR-023 · Keep the platform admin away from patient and clinical data

- **Status:** accepted
- **Date:** 2026-12-14
- **Deciders:** project owner
- **Proposed by:** @rafasdoliveira
- **Accepted by:** @rafasdoliveira, 2026-12-17
- **Related:** #3, ADR-022, [C1 · Context](../architecture/c1-context.md)

## Context

In the prototype the `admin` role listed every appointment, every patient and every anamnesis of every psychologist, including the answers about a child's sleep, family and punishments. Health data is sensitive personal data under the LGPD (art. 11), and the psychologist's professional secrecy (CFP code of ethics, Resolution CFP 001/2009 on the record) limits access to the record to the professional and, in some cases, the patient. In the new product the admin is the SaaS operator, who manages accounts and answers support tickets and has no reason to read a record.

## Decision

- The platform admin manages accounts (create, activate, deactivate), users' access and support tickets, and sees aggregate usage numbers without any patient attribute.
- No route, report, export or support screen returns patient data or clinical content (anamnesis, progress notes, appointment notes, patient names) to the platform admin. The admin routes live in the `platform-admin` module and query only account, user and ticket data.
- A support ticket carries what the user writes; the screen warns the user not to put patient data in it.
- When support needs to see a problem in an account, the account's owner shows it; there is no "impersonate user" feature.

## Alternatives considered

- **Admin with full access, as in the prototype:** convenient for support, but it exposes health data to the operator and breaks professional secrecy.
- **Access with the user's consent, logged (break glass):** common in health systems; postponed until support needs it, and then it needs its own ADR with the consent and audit rules.

## Consequences

- **We gain:** the SaaS operator does not handle sensitive data, which shrinks the LGPD exposure and keeps the product consistent with the profession's ethics.
- **We pay:** support cannot look at the data to diagnose a problem; it depends on the user's description and on logs, which carry no personal data.
- **Revisit when:** support repeatedly cannot solve problems without seeing the data, which calls for the consented access above.
- **Rule in the code:** "Sensitive data and security" in `AGENTS.md`; e2e tests in `platform-admin` that try to read patients and records with an admin session and expect a refusal.
