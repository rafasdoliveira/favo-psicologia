# ADR-029 · Run production on Amazon Lightsail in São Paulo, with a managed PostgreSQL

- **Status:** proposed
- **Date:** 2026-12-30
- **Deciders:** project owner
- **Proposed by:** @rafasdoliveira
- **Accepted by:** —
- **Related:** #96, #98, #103, ADR-008, ADR-021, ADR-023, ADR-024, ADR-025, [Deployment](../architecture/deployment.md)

## Context

Nothing runs outside the developers' machines yet, and the first production delivery needs a place for the web app, the API and the database. On 2026-12-30 the owner set two limits: about R$ 150 a month at the start, and the database and its backups in Brazil, because they hold health data of patients, minors included. Clinical records cannot be lost (CFP retention), and one person runs the system, so backups that depend on someone remembering them are a risk. The refresh cookie is `SameSite=Strict` (ADR-024), which needs the web app and the API on the same site. The creation of a platform admin is done in the database (`docs/platform-admin.md`), which needs a way to reach it.

## Decision

Everything runs in the São Paulo region of AWS (`sa-east-1`), on Lightsail:

- **Server:** one Linux instance of 1 GB runs two containers: Caddy, which holds the TLS certificate, serves the built web app and sends `/api` to the API; and the API. One address (`app.<domain>`) serves both, so there is no CORS nor a second site.
- **Database:** a managed PostgreSQL of 1 GB, in private mode: only the instance reaches it, never the internet. The connection uses TLS. Its version is the newest that Lightsail offers, and `docker-compose.yml` and CI use the same one.
- **Backups:** the automatic ones of Lightsail (restore to any moment of the last 7 days), a manual snapshot before each release with a migration, and a monthly snapshot. How long the snapshots are kept comes with the retention policy (#98). A restore is tested before the first real patient and every three months.
- **Headers:** Caddy sends `Strict-Transport-Security` and `Referrer-Policy: no-referrer` (SPEC-003, AC-10). `TRUST_PROXY=1`, since Caddy is the only proxy.
- **Secrets:** in a file of the instance that only its administrator reads, never in the repository nor in the image. The access key of the pipeline is a secret of the `production` environment of GitHub, which asks for the owner's approval.
- **Access:** SSH by key only. The database is opened through the instance, only by the owner, to do what `docs/platform-admin.md` says and to restore a backup. The AWS account uses MFA.
- **Pipeline:** after `release.yml` creates the tag (ADR-008), a workflow builds the image of that version, waits for the owner's approval, applies the migrations with `prisma migrate deploy`, starts the new version and checks `GET /health`. If the check fails, the previous image comes back; a migration is not undone, so each one has to work with the previous version too.
- **One instance of the API:** the attempt limits stay in its memory. A restart clears them, which is accepted; the shared store (#103) is needed only before a second instance, and it will be PostgreSQL, without a Redis to pay for.

Monthly cost, from the AWS price list of 2026-12-01 for São Paulo (744 hours, US$ 1 = R$ 5.68 on 2026-12-30), before taxes:

| Item | US$ | R$ |
| ---- | --- | -- |
| Instance of 1 GB with a public IPv4 | 7 | 40 |
| Managed PostgreSQL of 1 GB | 15 | 85 |
| **Total** | **22** | **125** |

Snapshots cost US$ 0.05 per GB a month on top of it. The domain is not included. The exchange rate and taxes can take the bill past R$ 150.

To confirm in the AWS console before creating anything: the PostgreSQL versions offered (the documentation lists up to 16, and the project uses 17 today) and that the 1 GB database is encrypted at rest (the documentation says so for the managed databases, without naming the plan).

## Alternatives considered

- **One server with the API and PostgreSQL together (2 GB, US$ 12):** about R$ 57 cheaper, but backups, restores and database updates would be ours, and losing the server could mean losing records. It is the wrong place to save.
- **Lightsail containers in place of the instance (US$ 10, total US$ 25):** no server to update, but no shell, so the platform admin and a restore would need the database opened to the internet, and about R$ 142 leaves no room for snapshots.
- **RDS with EC2 or Fargate:** more control (own encryption keys, up to 35 days of backups). The smallest RDS alone costs about US$ 25 before the disk, which with the server passes the budget. It is the natural next step.
- **AWS in the United States:** usually cheaper, but health data would leave the country (LGPD, art. 33), against the owner's decision.

## Consequences

- **We gain:** automatic backups of the records, data in Brazil, one address for the web app and the API, and a fixed price within the budget.
- **We pay:** one instance is a single point of failure, with some seconds offline at each release and longer if it breaks; the updates of its system are ours; the automatic backups go back only 7 days; and the memory of 1 GB has to be watched.
- **Revisit when:** the bill, the memory or the traffic passes the plan, an outage hurts who pays, or a second instance is needed: then RDS and more than one instance of the API.
- **Rule in the code:** [Deployment](../architecture/deployment.md) and "Versions and releases" in `AGENTS.md`; the image, the Caddy configuration and the workflow come with their own issue, once this ADR is accepted.
