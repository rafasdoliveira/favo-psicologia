# Privacy (LGPD)

Which personal data favo-psicologia keeps, why, who reads it and who processes it besides the system. It is the base of the privacy text (`/privacy`), of the retention policy and of the data protection impact report (RIPD) that comes before production.

Rules for this folder:

- It describes what the code does today; a table or field with personal data that is created, moved or removed updates `data-map.md` in the same PR
- No real personal data, not even as an example
- The legal bases are a **proposal** until a legal review confirms them; each one says so while it is not confirmed
- What is decided (retention, deploy) lives in ADRs; these files point to them

| File | What it holds |
| ---- | ------------- |
| [data-map.md](data-map.md) | Map of the personal data: tables, fields, roles under the LGPD, legal bases and who reads each group |
| [ripd.md](ripd.md) | Draft of the data protection impact report (RIPD), to complete with the deploy and the retention policy |
