# ADR-031 · Keep the files people send in a private bucket in São Paulo, served by the API

- **Status:** proposed
- **Date:** 2026-12-30
- **Deciders:** project owner
- **Proposed by:** @rafasdoliveira
- **Accepted by:** —
- **Related:** SPEC-036, #190, #96, #137, ADR-021, ADR-022, ADR-025; ADR-029 (proposed in #96)

## Context

Favo stores no files today: everything is in PostgreSQL. The approved prototype has photos of places and rooms (SPEC-036), and the support tickets are to get attachments (US-015, #137), which may carry personal data. The deploy is on hold: its proposal, ADR-029, runs the API on one small server with a managed PostgreSQL, both in São Paulo, within about R$ 150 a month, and says nothing about files. The owner wants the data in Brazil, and one person runs the system, so whatever needs a backup done by hand is a risk. The tests and the development have to work without an account in a cloud.

## Decision

- The API has one interface to store, read and delete a file by its key, with a driver chosen by an environment variable, as the e-mails have (ADR-025). No other code knows where a file is.
- **In production** the driver writes to a **private bucket** of object storage compatible with S3, in `sa-east-1`, encrypted at rest, with no public access. Its key is a secret of the server, limited to that bucket.
- **In development, in the tests and in CI** the driver writes to a folder of the disk ignored by git. The API refuses to start with this driver in production.
- The browser never talks to the bucket: it sends the file to the API, which checks and rewrites it, and reads it through an address of the API signed and valid for a short time. The one place that decides who sees a file is the API.
- The key of a file is random and carries no name of a person, of a clinic or of the original file. The database keeps the key, the account and what the file belongs to, never the bytes.
- Deleting a file in the app deletes it from the bucket.

## Alternatives considered

- **The disk of the server, also in production:** nothing to hire, but a file is lost with the server, enters no automatic backup, does not follow a new version of the container unless a volume is managed by hand, and prevents a second instance of the API.
- **PostgreSQL, in a column of bytes:** one backup and one transaction for everything, and enough for a few photos. But the images would fill the small managed database of ADR-029, make every backup and restore of the clinical records larger and slower, and pass through its memory at each view. It is the fallback if the owner wants no other service: only the driver changes.
- **The browser sending straight to the bucket, with a signed address:** spares the server, but the file arrives without being checked nor cleaned of its metadata, which would need a second step, and it opens the bucket to another site.
- **A service of images (such as Cloudinary):** resizes and delivers by itself, but it is one more operator with personal data, usually outside Brazil (LGPD, art. 33).

## Consequences

- **We gain:** files that survive the server, the clinical database kept small, one rule of access in the API, and tests without a cloud.
- **We pay:** one more service to hire, configure and watch, with a small monthly cost by GB to be checked in the price list before it is created; the traffic of the images goes through the only server; and the files and the database are backed up apart, so a restore may leave one without the other.
- **Revisit when:** the traffic of the images weighs on the server (then a CDN in front of it, or addresses signed by the bucket), the files of patients arrive (they need their own rules of access and retention, #98), or the deploy leaves AWS.
- **Rule in the code:** the storage module of `apps/api` and its variables in `.env.example`; the e2e tests of SPEC-036 that try a changed or expired address; the bucket enters the C4 diagrams in the pull request that creates it (ADR-013).

---

Checklist before accepting:

- [x] The context makes sense without having been in the conversation
- [x] There is at least one real alternative, with the reason it was rejected
- [x] There is at least one negative consequence
- [x] The decision says where it is checked (test, lint, hook, AGENTS.md)
