# Code map

Where each thing lives, so the agent finds it without sweeping the repository. Update it in the same PR that creates, moves or removes files (AGENTS.md, "Structure").

One row per relevant file or folder, saying what it does in a few words. Test files and generated files are left out.

## Repository infrastructure

| Path                        | What it is                                                                       |
| --------------------------- | -------------------------------------------------------------------------------- |
| `AGENTS.md`                 | Rules for every AI agent; `CLAUDE.md` and `GEMINI.md` only import it             |
| `.agents/skills/`           | Skills (task scripts); `.claude/skills` is a link to this folder                 |
| `.claude/agents/`           | Subagents: `code-reviewer`, `test-writer` and `ux-reviewer`                      |
| `.claude/`, `.codex/`, `.gemini/`, `.geminiignore` | Permissions of each AI tool, equivalent to each other     |
| `.githooks/`                | Git hooks (`commit-msg`, `pre-commit`, `pre-push`), enabled by `setup`           |
| `.github/workflows/`        | CI, PR conventions, PR labels, label sync, spec issues, user story numbers and release |
| `.github/ISSUE_TEMPLATE/`   | Issue templates: `user-story`, `feature`, `bug` and `task`                       |
| `.github/board.json`        | The GitHub Projects board: owner, number, columns and fields                     |
| `.github/labels.json`       | Every repository label (name, color, description)                                |
| `scripts/setup.mjs`         | Sets up the clone: hooks, the skills link and, if not chosen yet, the autonomy mode |
| `scripts/autonomy.mjs`      | The autonomy modes (supervised, autonomous) and their rules in the three AI tools |
| `.agents/autonomy.json`     | The autonomy mode the project chose (`null` until someone chooses)               |
| `scripts/git-conventions.mjs` | Commit, branch, PR title and target rules                                      |
| `scripts/block-secrets.mjs` | Blocks `.env`, keys and tokens in the commit                                     |
| `scripts/labels.mjs`        | Automatic PR labels and `labels.json` sync                                       |
| `scripts/spec-issues.mjs`   | Creates the issue of each approved spec, as a sub-issue of its user story        |
| `scripts/user-stories.mjs`  | Next `US-NNN` and numbering of the user stories opened without one               |
| `scripts/board.mjs`         | Moves issues on the board and fills in their fields                              |
| `scripts/version.mjs`       | Reads the project version, checks it on the PR to `main` and publishes the release |
| `scripts/github.mjs`        | GitHub API calls through `fetch`                                                 |
| `scripts/permissions.mjs`   | Checks that the three AI tools decide the same (`.agents/permissions.json`)      |
| `scripts/check-docs.mjs`    | Checks that every file cited in the documentation exists                         |
| `scripts/toml.mjs`          | Minimal TOML reader used by the scripts                                          |
| `scripts/apply-profile.mjs` | Applies a profile from `profiles/` to the AI tools, hooks, Dependabot and CI     |
| `profiles/`                 | Stack profiles (`node`, `python`, `java`) and the template to create others      |
| `.agents/permissions.json`  | Examples of the expected decision in the AI tools                                |
| `docs/`                     | Specs, architecture (C4), ADRs, postmortems, templates and these support documents |

## Project code

### Workspace

| Path                  | What it is                                                                 |
| --------------------- | -------------------------------------------------------------------------- |
| `package.json`        | Project version, pnpm version, the scripts that run in every package and lint-staged |
| `pnpm-workspace.yaml` | The workspace packages and the dependencies allowed to run build scripts   |
| `docker-compose.yml`  | Local PostgreSQL (also for the API e2e tests) and Mailpit, which captures the e-mails |
| `.env.example`        | Environment variables of the API and the web, without real values          |
| `.nvmrc`              | Node.js version (24) used locally and in CI                                |

### API (`apps/api`)

| Path                                  | What it is                                                         |
| ------------------------------------- | ------------------------------------------------------------------ |
| `apps/api/src/main.ts`                | Bootstrap: creates the app, applies `configureApp` and listens on the port |
| `apps/api/src/app.setup.ts`           | `configureApp`: `/api` prefix (except `/health`), CORS, trust proxy, the error filter and shutdown hooks, shared with the e2e tests |
| `apps/api/src/app.module.ts`          | Root module: configuration, Prisma and the feature modules         |
| `apps/api/src/prisma/`                | `PrismaService` (Prisma client with the PostgreSQL adapter), global module |
| `apps/api/src/health/`                | `GET /health`: `HealthService` checks the database, the controller answers |
| `apps/api/src/auth/`                  | `/api/auth`: sign-up, e-mail confirmation and resend (`SignUpService`, SPEC-001); sign-in, refresh, sign-out and `me` (`SessionService`, `SignInAttempts`, refresh cookie, SPEC-002); the daily removal of the sessions finished for more than 30 days (`SessionCleanupService`, #102); forgot and reset password (`PasswordResetService`, SPEC-003); the global `AccessTokenGuard` with `@Public()`, `@Auth()` and `@For()`, which says who a route is for (SPEC-014) |
| `apps/api/src/mail/`                  | `MailService` and its drivers (Mailpit locally, Resend in production), chosen by `MAIL_DRIVER` (ADR-025); `MailQueue` sends many after the request, at the pace the provider accepts, and tries again what it refused for a while |
| `apps/api/src/common/`                | Error filter (`{ message, fields? }` in pt-BR, generic 500), `SchemaValidationPipe` with the `@favo/shared` schemas, `@RateLimit` per IP and the in-memory `RateLimiter`, `isUuid`, `literal` (a search taken as plain text by `contains`), and `BackgroundWork` (work done after the answer, awaited on shutdown) |
| `apps/api/src/accounts/`              | `/api/account`: the data of the signed-in psychologist and of her account, the correction of the names (`MyAccountService`) and the change of the password, done by `PasswordChangeService` of `auth/` (SPEC-018); `/api/account/fiscal-data`, how she attends and her CPF (`FiscalDataService`, SPEC-029) |
| `apps/api/src/patients/`              | `/api/patients`: list, register, record, edit and status of the account's patients and their guardians (`PatientsService`, SPEC-004); `recipient.ts`, who receives an e-mail about a patient: the patient or the guardian of a minor (SPEC-030, SPEC-031) |
| `apps/api/src/appointments/`          | `/api/appointments`: the schedule of the account by Brasília days, one appointment or a series with the clash warning, one appointment, and its change, with a revision against outdated forms, or cancellation, alone or with the following ones of the series (`AppointmentsService`, SPEC-005, SPEC-006); the fee and the payment of each one (`PaymentsService`, SPEC-007), and the missed session with its charge (`MissedSessionsService`, SPEC-025); `lockAppointment` keeps a miss and a progress note of the same session from being stored together; `/api/schedule-settings`, the working hours and the reminders (`ScheduleSettingsService`), and `/api/schedule-blocks`, the blocks, which refuse a session and may cancel the ones inside, with `cancellation-email.ts` (`ScheduleBlocksService`, SPEC-030) |
| `apps/api/src/reminders/`             | The reminders by e-mail (SPEC-031, ADR-030): `ReminderSender` looks every 5 minutes for the sessions to remind, when `REMINDERS_ENABLED` is on (`reminders-enabled.ts`, in `appointments/`), and claims each one in the database, `reminder-email.ts` writes it; `/api/reminders/declined`, who said they are not coming, and the public `/api/reminder-links`, the answer and the way out by the token of the link (`RemindersService`) |
| `apps/api/src/billing/`               | `/api/billing`: the totals of a period or of a patient and the appointments behind them, each with its situation (`BillingService`, SPEC-008); `/api/receipts`, the payments and where the receipt of each one stands (`ReceiptsService`), and the files for Carnê-Leão (`ReceiptFilesService`, with the official layout in `receipt-csv.ts`), SPEC-029 |
| `apps/api/src/home/`                  | `/api/home`: what needs attention now, in one answer (`HomeService`, SPEC-021) |
| `apps/api/src/records/`               | The clinical record: `/api/patients/:id/anamnesis`, read and written only by the psychologist who started it, with a revision against outdated saves, its corrections and versions, and the model fixed by the first save (`AnamnesesService`, SPEC-009, SPEC-010, SPEC-019); `/api/patients/:id/progress-notes`, the notes of the sessions and the appointments they can be linked to, with their corrections and versions (`ProgressNotesService`, SPEC-011, SPEC-012) |
| `apps/api/src/care/`                  | `/api/patients/:id/care`: the contract and the goals with their versions, the referrals, the closing and the resumption (`CareService`, SPEC-025); `RecordAccessService`, who may read and write the record of a patient, one change at a time, which `documents` uses too |
| `apps/api/src/documents/`             | `/api/patients/:id/documents`: the psychological documents, drafted, issued, never changed after that, and delivered (`DocumentsService`), what a new one is filled in with (`DocumentDefaultsService`, `usual-times.ts`, SPEC-026) and the copy of the whole record (`RecordCopyService`, `record-page.ts`, SPEC-027) |
| `apps/api/src/support/`               | `/api/support-tickets`: the tickets of the signed-in person, found by subject, code or situation, their messages, the reply, the closing and the link to an older one (`SupportTicketsService`, SPEC-013, SPEC-024); `ticket.ts` is what both sides share: the search, the closing and the answer of the API |
| `apps/api/src/platform-admin/`        | `/api/platform-admin/accounts`: the accounts, found by name or e-mail, situation and creation period, with how many patients and appointments of the month each has and its last access, deactivated and reactivated by the platform admin (`AccountsService`, SPEC-014, SPEC-017, ADR-027); `/api/platform-admin/tickets`: the support tickets of every account, found, answered and closed by them (`TicketsService`, SPEC-015, SPEC-024); `/api/platform-admin/usage`: the totals of accounts and the appointments by month in Brasília (`UsageService`, SPEC-016); no patient or clinical data (ADR-023) |
| `apps/api/prisma/schema.prisma`       | Database schema: users (CRP compared through `crp_key`; a platform admin has none, nor an account), accounts, memberships, e-mail confirmation tokens, sessions, refresh tokens, password reset tokens, patients (with `sort_key` and `name_key` without accents), guardians, appointments (with `series_id`, `fee`, `paid_on`, `missed` and `fee_before_missed`), anamneses with their versions, progress notes with their versions, the care of each patient (contract, goals, referrals and closings), the psychological documents with their deliveries, and support tickets (`number`, whose code is `CH-<number>`, and `linked_to_id`) with their messages, fiscal data, receipts with their payers and files (SPEC-029), the settings and the blocks of the schedule (SPEC-030) and reminders (SPEC-031) |
| `apps/api/prisma/migrations/`         | Migrations created by `prisma migrate dev`, applied in CI by `prisma:deploy` |
| `apps/api/prisma.config.ts`           | Prisma CLI configuration (schema, migrations, `DATABASE_URL`)      |
| `apps/api/test/`                      | e2e tests and their Jest configuration                             |
| `apps/api/test/support/`              | `createTestApp` (app with a fake `MailService` and a log that keeps every line) and fake data |
| `apps/api/jest.config.js`             | Jest for the unit tests (maps the `.js` imports of the generated Prisma client) |
| `apps/api/nest-cli.json`, `tsconfig.json`, `tsconfig.build.json` | Nest CLI build and TypeScript (CommonJS, `nodenext`) |
| `apps/api/.oxlintrc.json`             | oxlint rules of the API (type-aware)                                |

### Web (`apps/web`, brought from the prototype)

| Path                              | What it is                                                             |
| --------------------------------- | ---------------------------------------------------------------------- |
| `apps/web/src/main.tsx`, `App.tsx` | Providers (TanStack Query, router, auth) and the routes                 |
| `apps/web/src/pages/`             | Sign-in, sign-up, e-mail confirmation and resend, forgot and reset password, terms and privacy (provisional), the dashboard, which frames the pages of each module with its menu, and `MorePage`, the "Mais" of the phone; `AnswerPage` and `StopRemindersPage`, public, opened by the links of a reminder (SPEC-031) |
| `apps/web/src/pages/account/`     | "Minha conta", at `/account` (SPEC-018): `AccountPage` with `NamesForm`, `FiscalDataForm` (SPEC-029) and `PasswordForm`; opened by her name in the side menu and by "Mais" on the phone |
| `apps/web/src/pages/patients/`    | Patient list (`PatientsPage`, SPEC-004) and the page of a patient by tabs (SPEC-022), routed by `PatientRoutes` under `/patients`: `PatientLayout` (the top and the tabs), `PatientOverview` ("Visão geral"), `PatientRegistration` ("Cadastro"); `PatientDrawer`, the form to create and edit, over the page; `patient-paths.ts` (the tabs and which addresses leave them); `PatientPageLayout` is the frame of a document of one patient; `BackToPatients` is the link back to the list as it was left; `format.ts` and the test `fixtures.ts` |
| `apps/web/src/pages/drawers.tsx`  | `DRAWERS`: the addresses that open a drawer, each with the page behind it when opened directly; a new drawer enters here (SPEC-022) |
| `apps/web/src/pages/home/`        | `/home`, the start page (`HomePage`, SPEC-021); its data comes from `useHomeQuery`, which the side menu shares |
| `apps/web/src/pages/schedule/`    | The schedule (SPEC-005, SPEC-023): `SchedulePage` (the period, the days of the phone and the filter) over `ScheduleGrid`, placed by `grid.ts` (hours, lanes, free time and the titles) with the state of each session in `session-state.ts` and the minute in `useNow.ts`; `NewAppointmentDrawer` at `/schedule/new`; the page of a session, `AppointmentPage`, with `RescheduleDrawer` and the cancellation (SPEC-006), `PaymentDialogs.tsx` (fee and payment, SPEC-007), `MissedDialog` (SPEC-025), routed by `ScheduleRoutes` under `/schedule`; the blocks (`BlockDrawer`, `BlockDetails`, `block-format.ts`), who is not coming (`DeclinedReminders`), the working hours and the reminders at `/schedule/settings` (`ScheduleSettingsPage`) and the warning `OutsideHours` (SPEC-030, SPEC-031); `form-parts.tsx` (fields and the questions before saving that both forms use), `format.ts` and the test `fixtures.ts` |
| `apps/web/src/pages/finances/`    | `/finances` (`FinancesPage`, with the month and the custom period of `period.tsx`) and its tab "Recibos" (`ReceiptsTab`, `ReceiptPayerDialog`, `ReceiptFileDialog`, and `ReceiptFilePage` at `/finances/receipts/:id`, SPEC-029), routed by `FinancesRoutes`; the tab "Financeiro" of the patient's page (`PatientFinances`), `parts.tsx` (totals and list both use) and the test `fixtures.ts` (SPEC-008) |
| `apps/web/src/pages/records/`     | The anamnesis (SPEC-009, SPEC-010, SPEC-019): `AnamnesisPage` with the choice of the model (`AnamnesisModelChoice`), the form by sections (`AnamnesisForm`), the finished record (`AnamnesisRecord`, also what is printed) with its `AnamnesisHistory`, or the correction (`AnamnesisCorrection`); both forms share `useAnamnesisAnswers` and `QuestionField`; `AnamnesisVersionPage` with a previous version, and the tab "Anamnese" of the patient's page (`AnamnesisTab`), with `anamnesis-status.ts` and `anamnesis-action.ts` (where it stands and what can be done, also in "Visão geral"). The progress notes (SPEC-011, SPEC-012): `ProgressNotesPage`, the tab "Evoluções", with the summary and the list by month (`NoteList`), `ProgressNoteFormPage` (new) and `ProgressNoteEditPage` (correction), which share `ProgressNoteForm`, `ProgressNoteHistoryPage` with the versions, and `NoteCard`. Both use `RecordLoading` and `SectionFailure`; routed by `PatientRoutes` |
| `apps/web/src/pages/care/`        | The tab "Acompanhamento" (SPEC-025): `CarePage` with the start (`CareStart`) or the history (`CareOverview`, `history.ts`), `CareDrawer` with `ContractForm`, `GoalsForm`, `ReferralForm` and `ClosingForm`, over `form-shell.tsx` (`useSaveForm`, `FormShell`); `care-status.ts` and the test `fixtures.ts` |
| `apps/web/src/pages/documents/`   | The tab "Documentos" (SPEC-026): `DocumentsPage`, and the pages `DocumentTypesPage`, `NewDocumentPage` and `DocumentPage`, which writes a draft (`DocumentEditor`, `useDocumentDraft`) or shows what was issued (`IssuedDocument`), both with `DocumentSheet`, and prints it with `DeliveryProtocol`; `DeliveryDrawer`; the whole record (`RecordCopyDrawer`, `RecordCopyBox`, SPEC-027); and the test `fixtures.ts` |
| `apps/web/src/pages/support/`     | The support tickets (SPEC-013, SPEC-024): `SupportPage`, routed by `SupportRoutes` at `/support` and `/support/:id`, and `NewTicketDrawer` at `/support/new`; what the platform admin uses too: `TicketsLayout` (the list beside the conversation), `TicketList` with `useTicketFilters`, `Conversation` (loading, failure), `TicketView` (top, writing and closing), `TicketHistory`, `CloseTicket`, `format.ts` (dates and `historyOf`) and `parts.tsx`; the test `fixtures.ts` |
| `apps/web/src/pages/admin/`       | The screens of the platform admin: `AccountsPage`, with the filters in the address, a table from 1024 px and rows below (SPEC-014, SPEC-017), `PlatformTicketsPage`, at `/admin/tickets` and `/admin/tickets/:id`, on the parts of `pages/support/` (SPEC-015, SPEC-024), `UsagePage` (SPEC-016), routed by `AdminRoutes` under `/admin`; the test `fixtures.ts` |
| `apps/web/src/components/`        | `AppMenu.tsx` has the places of each role with their menus, `SideMenu` of the computer and `BottomMenu` of the phone (SPEC-020); `UnsavedChanges.tsx` asks before leaving a page with something not saved (`useUnsavedChanges`, with the words of each page); `PatientPicker.tsx` has the patients to choose from, in a form or as the filter of a page; `Paged.tsx` goes through the pages of a list, with the size, the count and the pages of `Pagination.tsx` at its foot; `LoadFailure.tsx` says that something did not load, with "Tentar novamente"; `BackLink.tsx` is the link back at the top of a page; `PageBehind.tsx` holds what a page would navigate by itself while a drawer covers it; `SignOut.tsx` is "Sair" with its question (`useSignOut`, `SignOutButton`, `SignOutFailure`), in the menus and in `MorePage` |
| `apps/web/src/components/ui/`     | Base components (shadcn/ui style), with `buttonStyles` for what is not a `Button`, `Select` (`select.tsx`) and `Combobox` with search (`combobox.tsx`), `Dialog` (`dialog.tsx`, which asks before closing with something typed), `Drawer` (`drawer.tsx`, the form over the page, SPEC-022), `Tabs` (`tabs.tsx`), `DatePicker` and `DateRangePicker` (`date-picker.tsx`, over `calendar.tsx`), `DataTable` (`data-table.tsx`, the lists with several values per item, with their filters, states and pages), `LeaveQuestion` (`leave-question.tsx`, the "Sair sem salvar?" of the dialog and of `UnsavedChanges`) and the `Toaster` of `sonner.tsx`, with `notifySuccess`, `notifyInfo`, `notifyWarning` and `dismissNotices` |
| `apps/web/src/components/auth/`   | Frame of the screens before signing in, alerts, `buttonLink`, the text field with its error (and the eye button of a password field), `NewPasswordField` (what a new password needs, marked while typing), `EmailLinkForm` (the page that asks for a link by e-mail) and `RequireAuth` |
| `apps/web/src/hooks/`             | `useDebounced` (a value once it stops changing, for a search), `useListMemory` (the search of the patients and the way back to their list or to the schedule as it was left, only in memory, with `ListMemoryProvider` of `components/`), `useDrawerRoute` (`useDrawerLink` and `useDrawerExit`, the way in and out of a drawer), `useLeaveGuard` (asks before leaving with something not saved), `useDocumentTitle`, `useKeepFocus` (the focus when another page of a list fails to load) and the TanStack Query hooks: `queries/`, `mutations/` and `queryKeys.ts` (`usePatients`, `usePatientOptions` and `usePatientMutations` for SPEC-004; `useAppointments` and `useAppointmentMutations` for SPEC-005 to SPEC-007; `useBilling` for SPEC-008, its keys under the appointments' so a change of one loads the totals again; `useAnamnesis` and `useProgressNotes` for the record, with the `CLINICAL_CONTENT` options that forget it when the screen closes, also used by `useCare` and `useCareMutations` (SPEC-025), `useDocuments` and `useDocumentMutations` (SPEC-026, SPEC-027), `useSupportTickets` and `usePlatformTickets`; `usePlatformAccounts` and `useSetAccountActive` for SPEC-014, `usePlatformTicketMutations` for SPEC-015, `usePlatformUsage` for SPEC-016); `useMediaQuery`, whether the screen matches a media query (false in jsdom), with `useWideScreen` for a computer, from 1024 px; `useTabParam`, the selected tab in `?tab=`; `useFilters`, the filters of a page in its address; `useListPosition`, the page and the size of a list in the address, with `queries/keepWhilePaging.ts` keeping the list on the screen while another page loads; `usePageTurn`, what `Paged` and `DataTable` do when the page changes; `useConfirmFocus`, for a confirmation after which the page moves the focus itself |
| `apps/web/src/lib/api.ts`         | HTTP client: `authApi`, `ApiRequestError`, the in-memory access token, `refreshSession` (one tab at a time) and `authorizedFetch` (refresh once on 401), `myAccountApi`, `patientsApi`, `appointmentsApi`, `billingApi`, `anamnesesApi`, `progressNotesApi`, `careApi`, `documentsApi`, `supportTicketsApi`, `platformAccountsApi`, `platformTicketsApi`, `platformUsageApi` |
| `apps/web/src/lib/receipts-api.ts`, `schedule-api.ts` | The calls of the receipts and fiscal data (SPEC-029), and of the settings, blocks and reminders (SPEC-030, SPEC-031); their hooks are `useReceipts`, `useReceiptMutations`, `useSchedule` and `useScheduleMutations` |
| `apps/web/src/lib/save-file.ts`   | Has the browser save bytes of the API as a file |
| `apps/web/src/lib/give-focus-back.ts` | Where the focus goes when a dialog or a drawer closes |
| `apps/web/src/lib/page-param.ts`  | The `?page=` and `?size=` of a list in the address |
| `apps/web/src/lib/query-client.ts` | The TanStack Query client of the app and of the tests: without a connection a save fails at once and is never sent later by itself |
| `apps/web/src/lib/safe-next.ts`   | The path to open after the sign-in, only inside the app |
| `apps/web/src/lib/dates.ts`       | A date between the form (`YYYY-MM-DD`), what is typed (`dd/mm/aaaa`) and the calendar, used only by `components/ui/` |
| `apps/web/src/lib/masks.ts`       | The symbols of a phone, CPF or date while it is typed, used by `MaskedInput` in `components/ui/` |
| `apps/web/src/lib/utils.ts`       | `cn`, which joins the Tailwind classes |
| `apps/web/src/contexts/AuthContext.tsx` | Session: the signed-in user, sign-in, sign-out, whether the session just ended, and the toasts of the sign-out and of an expired session |
| `apps/web/vite.config.js`         | Vite: `@` alias, `/api` proxy to the API, Vitest setup                 |
| `apps/web/src/test/`              | Vitest setup (`findBy` waits up to 3 s; a test up to 15 s, in `vite.config.js`), `renderAt` (a page with the app's providers; `path` shows the path and the search), `renderApp` (the whole app), `choose` (picks an option of a `Select` or `Combobox`), `wideScreen` (`wide-screen.ts`: a screen from 1024 px, where a `DataTable` is a table), `WithDrawers` (pages with their drawers over them); the first two with the `Toaster`, `findToast` and `pageRegions` of `toast.ts` (the toasts are cleared after each test: Sonner shows the active ones again to the next `Toaster`) and the checks of `index.html` and of the contrast of the design tokens |
| `apps/web/tsconfig.json`, `tailwind.config.js`, `.oxlintrc.json` | TypeScript, Tailwind theme (the colors are the variables of `apps/web/src/index.css`) and oxlint rules of the web app |

### Shared (`packages/shared`)

| Path                          | What it is                         |
| ----------------------------- | ---------------------------------- |
| `packages/shared/src/index.ts` | Exports the API contract types       |
| `packages/shared/src/health.ts` | `HealthResponse` of `GET /health`  |
| `packages/shared/src/auth.ts` | Sign-up schemas (zod) and messages, `validate`, `crpKey`, `PASSWORD_RULES`, `TERMS_VERSION` and the auth response types |
| `packages/shared/src/session.ts` | Sign-in schema, the session messages and types (`SessionResponse`, `SessionUser`) |
| `packages/shared/src/account.ts` | Schemas of the names and of the password change, messages and `MyAccount` of SPEC-018 |
| `packages/shared/src/password-reset.ts` | New password schema and the messages of SPEC-003 |
| `packages/shared/src/appointments.ts` | Appointment schemas, messages and types of SPEC-005 and SPEC-006; `shiftLike`, `seriesDates`, `checkSeries`, `addMonths`, `weekDays`, `saoPauloInstant` and `saoPauloParts` (Brasília time) |
| `packages/shared/src/money.ts`, `payments.ts` | Amounts in reais as text with two decimals (`parseFee`, `formatAmount`, `isCharged`); fee and payment schemas, messages and status of SPEC-007 |
| `packages/shared/src/billing.ts` | Situations, period rules, query schemas, messages and types of SPEC-008 |
| `packages/shared/src/receipts.ts` | Fiscal data, payers, files, situations, messages and types of SPEC-029 |
| `packages/shared/src/schedule-blocks.ts`, `schedule-settings.ts` | Blocks (`isBlockedDay`, `blockedDayOf`) and working hours (`isOutsideWorkingHours`), schemas, messages and types of SPEC-030; the second also has the settings of the reminders |
| `packages/shared/src/reminders.ts` | Messages, answers and schemas of the links of SPEC-031 |
| `packages/shared/src/home.ts`    | Type, messages, greeting and dates of the start page (SPEC-021) |
| `packages/shared/src/anamnesis-model.ts`, `anamnesis-child-model.ts`, `anamnesis-adult-model.ts`, `anamnesis-question.ts`, `anamnesis.ts` | The models of anamnesis (`ANAMNESIS_MODELS`, SPEC-019) with the sections and questions of each; rules of each answer, save and correction schemas, messages and types of SPEC-009 and SPEC-010 |
| `packages/shared/src/progress-notes.ts`, `text.ts` | Schemas, messages and types of the progress notes (SPEC-011, SPEC-012); `storableText`, what PostgreSQL accepts of a text |
| `packages/shared/src/care.ts` | Schemas, messages, labels and types of the care and of a missed session (SPEC-025) |
| `packages/shared/src/document-models.ts`, `document-text.ts`, `documents.ts` | The parts and fields of each psychological document, the text made from them (`documentPage`, the same in the preview and in what is stored) and the schemas, messages and types of SPEC-026 |
| `packages/shared/src/record-copy.ts` | Parts, schema and messages of the copy of the whole record (SPEC-027) |
| `packages/shared/src/support.ts` | Ticket, reply, answer, closing and list schemas, the code of a ticket, messages, status and types of SPEC-013 and SPEC-024 |
| `packages/shared/src/platform-admin.ts` | Messages, schemas and types of the accounts and their filters (SPEC-014, SPEC-017) and of the support tickets (SPEC-015) and the usage numbers (SPEC-016) for the platform admin |
| `packages/shared/src/patients.ts` | Patient schemas, messages and types of SPEC-004; `todayInSaoPaulo`, `ageOn`, `searchKey`, CPF and phone helpers |
| `packages/shared/package.json`, `tsconfig.build.json` | Built to `dist` (ESM) by `prepare` on `pnpm install`, and by `build` |
