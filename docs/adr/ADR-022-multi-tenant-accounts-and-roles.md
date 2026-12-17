# ADR-022 · Isolate data by account and give users roles in each account

- **Status:** accepted
- **Date:** 2026-12-14
- **Deciders:** project owner
- **Proposed by:** @rafasdoliveira
- **Accepted by:** @rafasdoliveira, 2026-12-17
- **Related:** #3, ADR-023, [C1 · Context](../architecture/c1-context.md)

## Context

The product is a SaaS used by independent psychologists and by clinics. In the prototype every record carried only the id of the user who created it, and two global roles existed (`admin`, `psicologo`). The new scope adds clinic owners who sublet rooms and renters who may have their own account or be only a record kept by the owner, and one person can be a psychologist with her own patients and also own a clinic. A psychologist's data (patients, records, finances) must never be visible to another account, including the clinic where she rents a room.

## Decision

- **Account** is the tenant: every business record has an `accountId`, and every query of a service filters by the account of the authenticated user, never by an id sent by the client.
- A **user** (a login) is a member of one or more accounts, with a role in each: `owner` or `member` for now. What an account can do (patient care, room sublets) is a set of features enabled on it, so one account can have both.
- A **renter** is a record of the clinic's account. When the renter has her own account, the record links to it, and she sees only the rentals of that record, never other data of the clinic; the clinic sees only the rental, never her patients.
- The **platform admin** is a flag of the user, outside any account, with its own routes (ADR-023).
- The account of the request is resolved by the API from the session and, when the user has more than one, from an account the user chooses and the API checks.

## Alternatives considered

- **Keep data owned by the user, as in the prototype:** simple, but it cannot express a clinic with several people, nor a person with two practices.
- **A database or schema per account:** strongest isolation, but migrations and operations multiply with each customer; row filtering with automated tests covers the risk at this size.
- **PostgreSQL row-level security from the start:** a second line of defense worth considering, but it adds a session variable to every connection through Prisma's adapter; left for when the access tests are in place.

## Consequences

- **We gain:** one model for independent psychologists, clinics and people with both roles; the sublet module does not leak clinical data between accounts.
- **We pay:** every model and query carries `accountId`, and forgetting the filter is a data leak, so each module needs an e2e test that tries to read another account's data.
- **Revisit when:** a customer requires physical isolation, or row-level security becomes cheaper than the tests.
- **Rule in the code:** "Code conventions" and "Tests" in `AGENTS.md` (filter by account, the forbidden-access e2e test); the `accounts` module when it exists.
