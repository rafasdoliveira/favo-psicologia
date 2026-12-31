# ADR-030 · Send the reminders from the API, with a claim in the database, and greet who receives them by name

- **Status:** proposed
- **Date:** 2026-12-30
- **Deciders:** project owner
- **Proposed by:** @rafasdoliveira
- **Accepted by:** —
- **Related:** SPEC-030, SPEC-031, US-019 (#199), ADR-021, ADR-025

## Context

The reminders of SPEC-031 are the first thing the system does at a given time instead of in answer to a request, and an e-mail sent twice, or to who did not accept, costs the trust of a patient. The deploy is not decided (#96), so the number of instances of the API is unknown: today it is one. The API already runs a daily task inside itself (the removal of finished sessions, #102), which may safely run twice; a reminder may not. The e-mail approved by the owner in the prototype on 2026-12-30 says "Olá, Beatriz.", while ADR-025 says that e-mails carry no patient names.

## Decision

- The API looks for the sessions to remind when it starts and every 5 minutes, with a timer of its own (`ReminderSender`), without a queue, a cron of the server or another service. It only does so with `REMINDERS_ENABLED=true` in the environment, which is off by default.
- Before sending, it inserts a row in `reminders`, unique by appointment and time of the session; a session that moves frees the time of its earlier reminders. Only who inserted it sends, whatever the number of instances. A send refused by the provider is marked and tried again by the same kind of claim, half an hour later or more, 3 times in all; one interrupted in the middle, or without an answer of the provider, is not, since nobody knows if it went out.
- The reminders, and the notice of a session cancelled by a block (SPEC-030), carry the first name of who receives them (the patient, or the guardian of a minor), the name of the professional, the day and the time. It is an exception to the rule of ADR-025 only for that first name: no other name, never the one of a minor, and nothing that says it is about psychology.
- The links carry a random token, stored only as a hash, and do nothing when opened: who answers or stops presses a button.

## Alternatives considered

- **A scheduler of the cloud (EventBridge, cron of the host):** depends on the deploy, which is not decided, and still needs the claim, because these services deliver at least once.
- **A queue in PostgreSQL or Redis (pg-boss, BullMQ):** a new dependency, and a service in the second case, for one kind of task that runs a few times a day per account.
- **A lock of the whole check (`pg_advisory_lock`):** keeps two instances from checking at once, but does not say what was already sent after one of them stops.
- **An e-mail without any name:** keeps ADR-025 as it is, but reads like spam and differs from what was approved.

## Consequences

- **We gain:** reminders with one instance or many, without another service to run, and the record of what was sent and answered.
- **We pay:** a reminder is lost if the API stops in the middle of sending it; while the API is down nothing is sent, and what was due the day before is not sent on the day of the session; Resend, outside Brazil, receives the first name and the e-mail of patients, which has to be in the privacy policy (#100).
- **Revisit when:** there are other tasks with a time, the check takes longer than its interval, or the deploy brings a scheduler.
- **Rule in the code:** `apps/api/src/reminders/`, the unique index of `reminders`, and the tests of AC-5 to AC-12 of SPEC-031.

---

Checklist before accepting:

- [x] The context makes sense without having been in the conversation
- [x] There is at least one real alternative, with the reason it was rejected
- [x] There is at least one negative consequence
- [x] The decision says where it is checked (test, lint, hook, AGENTS.md)
