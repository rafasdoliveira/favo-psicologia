# ADR-027 · Let the platform admin see, by account, how many patients and appointments of the month it has

- **Status:** accepted
- **Date:** 2026-12-18
- **Deciders:** project owner
- **Proposed by:** @rafasdoliveira (written by the agent while writing SPEC-017)
- **Accepted by:** @rafasdoliveira, 2026-12-18
- **Related:** SPEC-017, US-009 (#117), ADR-023, ADR-026, SPEC-014

## Context

The owner asked to follow the use of each account in `/admin/accounts` (US-009, #117), with the number of patients and of appointments of the month of each one. ADR-023 gives the admin "aggregate usage numbers without any patient attribute", and ADR-026, still proposed, lets the admin count appointments only summed over every account, saying that a number by account "needs a new ADR". The contract of SPEC-014 also says that the admin sees of an account "nothing of its patients, not even a number". A count by account is not a patient attribute, but it says how big a practice is and how much a psychologist works, which is information about her business.

## Decision

- In the list of accounts (SPEC-017), the admin routes may count, for each account of the page, its patients (all of them, active or not) and its appointments of the current month in Brasília that already started and are not cancelled, the same rule as SPEC-016.
- Those queries read only the account, the start and the status of an appointment and the account of a patient, and return only the two numbers. No patient's name, birth date, contact, type, fee, note or any other attribute leaves the database to the admin.
- Everything else of ADR-023 stands: no route returns patient data or clinical content to the admin.

This ADR replaces the sentence of ADR-026 that the usage returns "no number by account", and the comment of `AccountSummary` that the admin sees "not even a number" of the patients.

## Alternatives considered

- **Only the total of the platform (ADR-026):** keeps the admin away from any number of a single practice, but does not show which accounts use Favo, which is the problem of US-009.
- **A use indicator without numbers ("em uso", "parada"):** reveals less about the size of the practice, but the owner asked for the counts, and the threshold of "parada" would be one more rule to decide.

## Consequences

- **We gain:** the admin sees which accounts use the platform and which stopped, to follow them up.
- **We pay:** the operator learns how many patients a psychologist has and how many sessions she does in the month; the terms of use and the privacy policy must say that the operator sees these counts. Two more admin queries read tables with clinical neighbors, and must stay limited to the count.
- **Revisit when:** the admin needs any other number by account (money, types of appointment), or a psychologist asks for these counts to be hidden.
- **Rule in the code:** the accounts service of `apps/api/src/platform-admin/`; the e2e tests of SPEC-017 that check that the answer has only the fields of the contract.
