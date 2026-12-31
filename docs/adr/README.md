# Architecture decisions (ADRs)

Each file records a decision: the context that forced it, what was decided, the rejected alternatives and the cost. The reason for using ADRs is in [ADR-001](ADR-001-keep-specs-decisions-and-postmortems-in-the-repository.md).

To create one: use the `record-decision` skill, or copy `docs/templates/adr.md` to `docs/adr/ADR-NNN-<slug>.md` with the next free number and add the row to the table below. An accepted ADR is not rewritten; if the decision changes, create another one and mark the old one "superseded by ADR-NNN".

ADRs 001 to 019 are reserved for the template and apply to every project created from it; the project's own ADRs start at 020. This way a new template ADR can reach an existing project without colliding with its own.

| ADR                                                                        | Decision                                                                            | Status   |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | -------- |
| [001](ADR-001-keep-specs-decisions-and-postmortems-in-the-repository.md)   | Keep specs, decisions and postmortems in the repository                             | accepted |
| [002](ADR-002-agents-md-as-the-single-source-of-ai-context.md)             | Keep `AGENTS.md` as the single source of the AI agents' context                     | accepted |
| [003](ADR-003-no-ai-co-authorship.md)                                      | Do not mark AI co-authorship in commits, PRs and issues                             | accepted |
| [004](ADR-004-create-the-issue-from-the-approved-spec.md)                  | Create the implementation issue from the approved spec                              | accepted |
| [005](ADR-005-enforce-conventions-with-dependency-free-node-scripts.md)    | Enforce the conventions with dependency-free Node scripts and git hooks             | accepted |
| [006](ADR-006-check-permission-parity-with-examples.md)                    | Check permission parity with examples simulated in the three tools                  | accepted |
| [007](ADR-007-stack-profiles-as-data.md)                                   | Describe each stack as data and generate each tool's rules with a script            | accepted |
| [008](ADR-008-version-in-the-project-and-release-from-main.md)             | Read the version from the project file and publish the release when CI on main passes | accepted |
| [009](ADR-009-english-as-the-template-language.md)                         | Write the template in English                                                       | accepted |
| [010](ADR-010-numbered-user-stories-before-the-spec.md)                    | Record each need as a numbered user story (US-NNN) before its specs                 | accepted |
| [011](ADR-011-choose-supervised-or-autonomous-agents-at-setup.md)          | Choose at setup whether the agents work supervised or autonomously                  | accepted |
| [012](ADR-012-any-team-member-accepts-adrs-and-approves-specs.md)          | Let any team member accept ADRs and approve specs, the author included              | accepted |
| [013](ADR-013-describe-the-architecture-with-c4-diagrams-in-mermaid.md)    | Describe the architecture with C4 diagrams in Mermaid, updated in the same PR       | accepted |
| [020](ADR-020-pnpm-monorepo-with-web-api-and-shared-packages.md) | Keep the web app, the API and the shared contract in one pnpm monorepo | accepted |
| [021](ADR-021-nestjs-prisma-and-postgresql-for-the-api.md) | Rewrite the API in NestJS with Prisma on PostgreSQL | accepted |
| [022](ADR-022-multi-tenant-accounts-and-roles.md) | Isolate data by account and give users roles in each account | accepted |
| [023](ADR-023-platform-admin-without-access-to-clinical-data.md) | Keep the platform admin away from patient and clinical data | accepted |
| [024](ADR-024-short-access-token-and-refresh-cookie.md) | Authenticate with a short access token and a refresh token in an httpOnly cookie | accepted |
| [025](ADR-025-send-e-mails-through-resend.md) | Send the system's e-mails through Resend, with Mailpit locally | accepted |
| [026](ADR-026-platform-admin-counts-appointments-by-month.md) | Let the platform admin count the appointments by month, and read nothing else of them | proposed |
| [027](ADR-027-platform-admin-sees-counts-by-account.md) | Let the platform admin see, by account, how many patients and appointments of the month it has | accepted |
| [028](ADR-028-shared-shadcn-components-in-place-of-native-fields.md) | Build the lists and fields of the web app from shared shadcn/ui components, in place of native elements | accepted |
| [029](ADR-029-run-production-on-lightsail-in-sao-paulo.md) | Run production on Amazon Lightsail in São Paulo, with a managed PostgreSQL | proposed |
| [030](ADR-030-send-the-reminders-from-the-api-with-a-claim-in-the-database.md) | Send the reminders from the API, with a claim in the database, and greet who receives them by name | proposed |
| [031](ADR-031-keep-files-in-a-private-bucket-behind-the-api.md) | Keep the files people send in a private bucket in São Paulo, served by the API | proposed |
