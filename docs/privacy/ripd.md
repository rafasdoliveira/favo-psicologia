# RIPD · Data protection impact report (draft)

- **Status:** draft: completed before production, with the deploy ADR (#96) and the retention policy (#98)
- **Updated on:** 2026-12-17
- **Related:** [data-map.md](data-map.md), ADR-022, ADR-023, ADR-024, ADR-025

The LGPD (art. 38) lets the ANPD ask the controller for this report when the processing may put fundamental rights at risk, which is the case of health data of patients, minors included. The psychologist is the controller of those data; this report is what favo, as the operator, gives them to build their own, and the report of favo as the controller of the users' data.

## 1. Description of the processing

- What: see [data-map.md](data-map.md), groups 1 to 4
- Who: psychologists (and, planned, clinics), their patients and guardians, the platform admin
- Scale: to be filled in before production (expected accounts and patients)

## 2. Necessity and proportionality

- Each field of the map has a purpose; fields without one are not created (data minimization, art. 6, III)
- Pending: a review of `appointments.notes`, free text that may carry clinical content outside the record

## 3. Risks and measures

| Risk | Measure today | Pending |
| ---- | ------------- | ------- |
| Another account reads a patient or a record | Every query filtered by the account of the token (ADR-022), with e2e tests of the forbidden access | — |
| The platform admin reads clinical data | No route of the admin reaches it (ADR-023) | Access to the database in production only by the owner, through the instance (ADR-029, planned) |
| Stolen session | Access token of 15 minutes, refresh in an `httpOnly` cookie with reuse detection (ADR-024); finished sessions removed after 30 days, except the last of each account, kept without its tokens | — |
| Password guessing | Attempt limits per IP and per e-mail | Shared counters with more than one instance (#103) |
| Leak through logs or e-mails | No names or clinical content in logs and e-mails | — |
| Loss of the record | — | Automatic backups of 7 days, snapshots and a tested restore (ADR-029, planned) |
| Data kept longer than needed | Record never deleted (CFP) | Retention periods and account closing (#98) |
| International transfer | Resend receives only name and e-mail | Database and backups in São Paulo (ADR-029, planned) |

## 4. Data subjects' rights

- Users: access and correction in the app; deletion of the account, pending (#98)
- Patients: requests go to the psychologist, the controller; favo has to give them the means (export of a patient's data, pending)

## 5. Conclusion

To be written after the pending items above, and reviewed by a legal advisor before production.
