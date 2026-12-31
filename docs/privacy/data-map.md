# Map of the personal data

- **Updated on:** 2026-12-30
- **Source:** `apps/api/prisma/schema.prisma`; access rules from ADR-022 and ADR-023
- **Legal bases:** proposal, not yet confirmed by a legal review

## Roles under the LGPD

favo-psicologia plays two roles, and the difference decides who answers to whom:

- **Controller** of the data of its users (psychologists, who only sublets rooms and the platform admin): it decides why and how the account, the sign-in and the support work (LGPD, art. 5, VI)
- **Operator** of the data of the renters of a clinic, which is the controller and decides what is recorded, and of the data of the patients and their guardians: the psychologist (or the clinic of the account) is the controller, decides what is recorded and is the one bound by professional secrecy and by the record retention of the CFP; favo processes on their behalf (LGPD, art. 5, VII, and art. 39)

The contract with the psychologist (terms of use) has to say this split before production (#100).

## Data groups

### 1. Users and accounts (favo is the controller)

| Table | Personal fields | Purpose | Legal basis (proposal) |
| ----- | --------------- | ------- | ---------------------- |
| `users` | `name`, `email`, `crp` (and `crp_key`), `password_hash`, `email_confirmed_at`, `terms_accepted_at`, `terms_version` | Create and keep the account, check that who sees patients is a registered psychologist, sign in | Contract (art. 7, V); the terms accepted, as proof of consent to the terms |
| `accounts`, `memberships` | `name` of the account (may be the psychologist's name) and its `search_key` (the same name lowercase and without accents, SPEC-017), `document` (the CPF or CNPJ of who only sublets rooms, shown only to the account itself, SPEC-032), role in the account | Isolate the data of each account (ADR-022); know who the customer is when there is no CRP | Contract (art. 7, V) |
| `clinic_places`, `rooms` | Address of the place, which may be the home of who sublets; the rooms have no personal data | Say where the rooms are (SPEC-033); kept with the account | Contract (art. 7, V) |
| `clinic_photos` and their files | Photos of the place and of the rooms, with the name given to each. None is asked for of people, and the screen warns of it, but one may show someone, and a patient at the reception would be revealed as such | Show the room to who looks for one (SPEC-036); removed with its files when the clinic asks. Where, when and with what each was taken is not stored. Files: the disk in development; in production, the bucket of ADR-031 (proposed) | Contract (art. 7, V) |
| `sessions`, `refresh_tokens` | Who signed in, when, last use, end | Keep the session and detect a reused refresh token (SPEC-002, ADR-024) | Contract (art. 7, V); security (art. 6, VII). No IP or browser is kept today. Removed 30 days after the session ends or expires, except the last session of each account, kept without its tokens for the last access (SPEC-017) |
| `fiscal_data` | `cpf`, `tax_regime` | Prepare the receipts for Receita Saúde (SPEC-029); erased for who attends through a company | Contract (art. 7, V) |
| `email_confirmation_tokens`, `password_reset_tokens` | Only the hash of the token, linked to the user | Confirm the e-mail, reset the password | Contract (art. 7, V) |

### 2. Patients and guardians (favo is the operator)

| Table | Personal fields | Sensitive? | Purpose | Legal basis of the controller (proposal) |
| ----- | --------------- | ---------- | ------- | ---------------------------------------- |
| `patients` | `name`, `social_name`, `sort_key`, `name_key` (both derived from the names), `birth_date`, `phone`, `email`, `cpf`, `reminders_accepted_at` (when the reminders were accepted, SPEC-031) | Data of minors when under 18 (art. 14) | Identify the patient and contact them | Health protection by a health professional (art. 11, II, f); best interest of the child or adolescent (art. 14) |
| `guardians` | `name`, `relationship`, `phone`, `email` | No | Contact the adult responsible for a minor | Same as the patient |
| `appointments` | Patient, date and time, type, `notes`, `fee`, `paid_on`, `missed` and `fee_before_missed` (SPEC-025) | The session itself reveals health care; `notes` may carry clinical content | Schedule and finances of the care | Health protection (art. 11, II, f); contract between psychologist and patient (art. 7, V) |

| `receipt_payers`, `receipts` | Name, relationship and `cpf` of who pays, when the receipt was issued | The CPFs and the payment together show who pays for the care of whom | Prepare the receipts for Receita Saúde (SPEC-029) | Legal obligation of the psychologist (art. 11, II, a) |
| `receipt_files`, `receipt_file_items` | CPF of the professional, of who pays and of the patient, name and relationship of who pays, date and amount of each payment, `description` | Same | Give the same file again; kept with no period yet (#98) | Same |
| `schedule_blocks`, `schedule_settings` | `reason` of a block (one of a list, only for the psychologist), working hours | No | Schedule of the psychologist (SPEC-030) | Contract with the psychologist (art. 7, V) |
| `reminders` | The session reminded and its time (erased when the session moves), when it was sent, `answer`, only the hash of the token of the links | The session itself reveals health care | Remind of the session and receive the answer (SPEC-031) | Consent, recorded by the psychologist and taken back by the link (art. 7, I, and art. 11, I) |

### 3. Clinical record (favo is the operator)

| Table | Personal fields | Sensitive? | Purpose | Legal basis of the controller (proposal) |
| ----- | --------------- | ---------- | ------- | ---------------------------------------- |
| `anamneses`, `anamnesis_versions` | `answers` (the whole intake form; the adult one also asks about sexuality, religion, violence, substances and suicide, all optional), `model` | Yes, health data (art. 11) | The psychologist's record (Resolution CFP 001/2009) | Regulatory obligation (art. 11, II, a) and health protection (art. 11, II, f) |
| `progress_notes`, `progress_note_versions` | `text` of each session | Yes, health data (art. 11) | Same | Same |
| `care_records`, `care_contracts`, `care_goals`, `care_referrals`, `care_closings` | Who follows the patient; what was agreed (fee, frequency, notice, other terms); `demand` and `goals`; the area, professional and reason of a referral; the reason and the summary of a closing (SPEC-025) | Yes, health data (art. 11) | Same | Same; contract (art. 7, V) for what was agreed |
| `psychological_documents` | `content` (what was typed) and `page` (the text as issued, with the name of the patient and of who signs); for a copy of the record, `page` repeats the identification, the goals, the anamnesis and the notes (SPEC-026, SPEC-027) | Yes, health data (art. 11) | Documents of Resolution CFP 6/2019, kept for at least 5 years; the patient's right of access (art. 18) | Same |
| `document_deliveries` | `name` of who received, as whom, date, whether the protocol was signed, `interview_reason` | May reveal health care | Proof of the delivery | Same |

Corrections keep every version, and a document issued never changes: the record is not deleted (CFP retention); the periods and what happens when an account closes come with the retention policy (#98).

### 4. Support (favo is the controller)

| Table | Personal fields | Purpose | Legal basis (proposal) |
| ----- | --------------- | ------- | ---------------------- |
| `support_tickets`, `support_messages` | Who opened, `subject` (and `search_key`, the same without accents), `text` of each message, when and by which side it was closed, and the older ticket it continues | Answer the user | Contract (art. 7, V) |

The text is free: a user may write patient data in it, against the guidance of the screen (SPEC-013, risks). What is done with it goes with the retention policy (#98).

### 5. Renters of the rooms (favo is the operator)

| Table | Personal fields | Sensitive? | Purpose | Legal basis of the controller (proposal) |
| ----- | --------------- | ---------- | ------- | ---------------------------------------- |
| `renters` | `name`, `crp` (and `crp_key`), `phone`, `email`, the account it is linked to and since when, and the invitation (only the hash of its token, valid for 7 days) | No | Know who rents each room and how to reach the person; nothing tells the clinic whether that person uses favo (SPEC-033), except when the person accepts an invitation or asks for a room, and then sees the own rentals (SPEC-035). How long it is kept after the renter leaves is an open point (#98) | Contract between the clinic and the renter (art. 7, V) |
| `rentals` | Which renter had which room and when, `amount` and `paid_on` | No | Rent the rooms without two at the same time, and know who has paid (SPEC-034). No notes and nothing of patients; a cancelled one stays, with the moment | Contract between the clinic and the renter (art. 7, V) |
| `room_requests` | `name`, `crp` (and `crp_key`), `phone` and `message` of who asks, the room and the time asked for, and the answer | No; the form asks not to mention patients | Take the request to who sublets the room (SPEC-035). The name and the CRP are the ones of the account when it was sent. How long it is kept, the refused ones included, is an open point (#98) | Steps before a contract, asked for by the person (art. 7, V) |

## Who reads each group

| Group | Psychologist of the account | Platform admin | Operators |
| ----- | --------------------------- | -------------- | --------- |
| 1. Users and accounts | Their own | Account name, owner's e-mail, status, dates (SPEC-014), last access (SPEC-017) | Resend: name and e-mail in the sign-up and password e-mails |
| 2. Patients and guardians | Those of the account | Never; only platform-wide totals of appointments (SPEC-016) and, by account, how many patients and appointments of the month it has, without any attribute of them (SPEC-017, ADR-027) | Resend: e-mail and first name of who receives a reminder or the notice of a cancelled session, with the name of the professional and the day and time (SPEC-030, SPEC-031, ADR-030 proposed). The file for Receita Saúde is downloaded and sent by the psychologist, never by favo |
| 3. Clinical record | Only who wrote it (SPEC-009, SPEC-011) and, in the care and the documents, who follows the patient (SPEC-025, SPEC-026) | Never (ADR-023) | None |
| 4. Support | Their own tickets | Every ticket (SPEC-015) | None |
| 5. Renters of the rooms | The members of the account that sublets; who rents sees only the own requests and rentals, without what the clinic wrote (SPEC-035) | Never | Resend: e-mail of who is invited, with the name of the place |

Every access rule above is checked in the API, never only in the screen, and proven by an e2e test that tries the forbidden access (`AGENTS.md`, "Tests").

## Operators (sub-processors)

| Operator | Data it receives | Where | Decision |
| -------- | ---------------- | ----- | -------- |
| Resend | Name and e-mail of the user, link of confirmation or reset; first name and e-mail of the patient, or of the guardian of a minor, with the day and time of the session and the name of the professional | Outside Brazil (international transfer, art. 33) | ADR-025, ADR-030 (proposed) |
| AWS (planned) | Everything, encrypted at rest | Brazil (São Paulo) | ADR-029 (proposed) |
| Google Calendar (planned) | Date and time of the appointments, without clinical data or patient names | Outside Brazil | After the MVP |

## Not kept on purpose

- Patient names and clinical content in logs, error messages, analytics or e-mails (`AGENTS.md`, "Sensitive data and security"), except the first name that greets who receives a reminder or the notice of a cancelled session, never the one of a minor (ADR-030, proposed); the API logs only ids and error names
- IP address and browser of the sessions
- Fonts and scripts from third parties: the web app serves its own font (`@fontsource-variable/instrument-sans`), so the browser calls no external host
