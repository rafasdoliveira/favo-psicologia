# Deployment (planned)

- **Level:** deployment
- **Scope:** production; the local environment is in `docker-compose.yml`
- **Updated on:** 2026-12-30
- **Related:** [ADR-029](../adr/ADR-029-run-production-on-lightsail-in-sao-paulo.md), ADR-008, [C2 · Containers](c2-containers.md)

## Purpose

Where each container runs in production and how a release gets there. Nothing here exists yet: it is the plan of ADR-029.

## Diagram

```mermaid
C4Deployment
  title Production of favo-psicologia (planned)

  Deployment_Node(browser, "Browser", "Computer or phone of the user") {
    Container(web, "Web app", "React", "Screens of every profile")
  }

  Deployment_Node(aws, "AWS Lightsail", "São Paulo, sa-east-1") {
    Deployment_Node(server, "Instance", "Linux, 1 GB, Docker") {
      Container(caddy, "Caddy (planned)", "Web server", "TLS, files of the web app, proxy of /api")
      Container(api, "API", "NestJS", "Rules and access control")
    }
    Deployment_Node(managed, "Managed database", "1 GB, private") {
      ContainerDb(db, "Database", "PostgreSQL", "All the data, with 7 days of automatic backups")
    }
  }

  System_Ext(resend, "Resend", "E-mail delivery")

  Rel(web, caddy, "loads the files and calls /api", "HTTPS")
  Rel(caddy, api, "forwards /api", "HTTP")
  Rel(api, db, "reads and writes", "SQL over TLS")
  Rel(api, resend, "sends e-mails", "HTTPS/JSON")
```

## How a release gets there

1. The release PR is merged into `main`; with green CI, `release.yml` creates the tag (ADR-008)
2. The deploy workflow builds the image of that version and waits for the owner's approval
3. With a migration in the release, a snapshot of the database is taken first
4. The migrations are applied with `prisma migrate deploy` and the new version starts
5. `GET /health` has to answer with the database up; otherwise the previous image comes back
