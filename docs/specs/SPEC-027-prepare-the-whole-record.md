# SPEC-027 · Prepare the whole record to hand over

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-018 (#192)
- **Issue:** #195
- **Type:** feat
- **Area:** `apps/api` (`documents` module), `packages/shared` (`record-copy`), `apps/web` (`/patients/:id/documents`)
- **Source:** US-018 (#192); prototype approved by the owner on 2026-12-30 (screens "Prontuário · preparar", "pronto", "registrar entrega" and "entregue", and their phone version)
- **Related ADRs:** ADR-022, ADR-023

## Problem

The patient, or who is responsible for them, has the right to what was recorded (Resolution CFP 001/2009; LGPD, art. 18). Today the psychologist can only print the anamnesis: the goals, the notes and the documents would have to be copied one by one, and nothing would tell what was handed over, when and to whom.

## Users

- **Psychologist with an account:** a few times a year, when a patient asks. Only who follows the patient (SPEC-025, AC-23).
- **Platform admin:** never sees a copy (ADR-023).

## Contracts and integrations

Created by this spec in the `documents` module, with the access rules of SPEC-026. The answers carry `Cache-Control: no-store`.

| Method | Path | Use |
| ------ | ---- | --- |
| POST | `/api/patients/:id/documents/record` | `{ id, requestedBy, from, to, parts }`: makes the copy and stores it as handed over; `from` and `to` null for everything |

- A copy is a document of the kind `record`, issued when it is made: it is read and delivered by the routes of SPEC-026, never changes, and is not in the list of documents. The list gains `recordCopy`: the last copy delivered and the last one made.

Web routes: `/patients/:id/documents/record` to prepare, a drawer over the documents (SPEC-022); the copy opens in `/patients/:id/documents/:documentId`.

## Acceptance criteria

Interface texts in pt-BR, as they must appear. In the examples it is 30/12/2026.

- **AC-1** · Given a patient, when "Preparar prontuário" is chosen in "Prontuário completo", then the form has "Pedido por" ("Paciente"), "Período" ("Completo") and, all marked, "Identificação", "Demanda, objetivos e encerramento", "Anamnese", "Evoluções" and "Documentos emitidos", with "O que não entra" and "Materiais e resultados de testes psicológicos ficam em pasta separada, só sua.".
- **AC-2** · Given a patient with the care, the anamnesis, notes and documents, when "Gerar prontuário" is chosen, then the API stores the copy and answers 201, and the page shows "Prontuário de Marina Duarte", "De 09/03/2026 a 30/12/2026. Gerado em 30/12/2026." and the parts numbered in that order: the name, the birth date and the guardians; the demand, the goals, the referrals and the closing; the questions answered of the anamnesis; each note from the oldest to the newest, with its date and its text as it is now; and the kind and the date of each document issued.
- **AC-3** · Given a part not marked, then it is not in the copy, and the others are numbered without a gap; with none marked, the API answers 400 "Escolha ao menos uma parte." and makes no copy.
- **AC-4** · Given "Últimos 12 meses" or "Escolher datas", then only the notes of the sessions and the documents issued in those days of Brasília enter; the identification, the goals and the anamnesis are always whole. An end before the start, or a date to come, answers 400 "Informe um período válido, até hoje.".
- **AC-5** · Given a part without anything, then it says "Nenhum registro."; given an anamnesis not finished, then its part says "Anamnese ainda não finalizada." before the answers.
- **AC-6** · Given a copy, then a note corrected, goals reviewed or a name changed afterwards does not change it.
- **AC-7** · Given a copy, then the page has "Contém dados sigilosos" and "Entregue só ao paciente ou ao responsável legal.", with "Imprimir com protocolo", as in SPEC-026 (AC-14), and "Registrar entrega", which only offers "Paciente" and "Responsável legal"; the API refuses another with 400 "Escolha quem recebeu.".
- **AC-8** · Given a delivery recorded, then "Prontuário completo" says "Última cópia entregue em 30/12/2026."; before any, "O paciente tem direito de acesso ao que foi registrado."; with a copy made and not delivered, "Cópia gerada em 30/12/2026, falta entregar." with "Ver cópia".
- **AC-9** · Given the same copy sent twice, by a network failure, then it is stored once and answered 200 the second time.
- **AC-10** · Given a patient of another account, a colleague of the account, a platform admin or no valid access token, then the route answers as in SPEC-026 (AC-19), and no copy is made.
- **AC-11** · Given any request or error of this route, then no log line or error answer carries the record nor the name of the patient; given a network failure or a 5xx answer, the form keeps what was chosen, with "Algo deu errado. Tente novamente em instantes.".

## Out of scope

- Materials and results of psychological tests, which stay out of the system.
- The earlier versions of the notes, of the goals and of the anamnesis, the contract, the missed sessions, the notes of the appointments ("Observações") and the finances.
- The whole text of the documents issued, each printed from its own page.
- A request of a court or of another professional, and the patient asking or reading by themselves.
- Exporting to a file other than the PDF of the browser.

## Risks and questions

The owner ordered on 2026-12-30 the development of the approved prototype without stops, so this spec is implemented while it is in review: the approval comes with the pull request that brings it. What the prototype does not answer was decided as below; none blocks AC-1:

- **The copy is stored whole (AC-6),** so what was handed over is known; it repeats clinical data in the database, and follows the same retention as the record (#98).
- **Notes as they are now (AC-2):** the prototype does not say whether the corrections go with them. If the owner or a psychologist says they must, the notes gain their versions.
- **The other periods (AC-4)** were proposed: the prototype only shows "Completo".
- **"Entregue em", without "à paciente" (AC-8),** so the text does not assume the gender.
- Depends on SPEC-026 being implemented first.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `193-care-cycle-and-documents`. Tests: `packages/shared/src/record-copy.test.ts` (shared), `apps/api/src/documents/record-page.spec.ts` (page), `apps/api/test/record-copy.e2e-spec.ts` (e2e), `apps/web/src/pages/documents/RecordCopy.test.tsx` (screens).

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | screens · AC-1 | ✅ 👁 |
| AC-2 | shared · AC-2; page · AC-2; e2e · AC-2; screens · AC-2 | ✅ 👁 |
| AC-3 | shared · AC-3; page · AC-3; e2e · AC-3; screens · AC-3 | ✅ |
| AC-4 | shared · AC-4; e2e · AC-4; screens · AC-4 | ✅ |
| AC-5 | page · AC-5 | ✅ |
| AC-6 | e2e · AC-6 | ✅ |
| AC-7 | shared · AC-7; e2e · AC-7; screens · AC-7 | ✅ 👁 |
| AC-8 | e2e · AC-8; screens · AC-8 | ✅ 👁 |
| AC-9 | shared · AC-9; e2e · AC-9; screens · AC-9 | ✅ |
| AC-10 | e2e · AC-10 | ✅ |
| AC-11 | e2e · AC-11; screens · AC-11 | ✅ |

- **Checked by eye** in Chrome, at 1280 and 390 px, with made-up data: the form and the copy; and the PDF of the browser, with the period, the parts and the protocol.
- "Completo" starts on the first day with something of the record: a session, the anamnesis, a note, the goals, a referral, a closing or a document issued.
- The copy has no CPF, as the printed anamnesis (SPEC-010, AC-14).
