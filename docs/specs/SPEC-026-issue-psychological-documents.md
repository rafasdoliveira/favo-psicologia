# SPEC-026 · Write, issue and deliver psychological documents

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-018 (#192)
- **Issue:** #194
- **Type:** feat
- **Area:** `apps/api` (new `documents` module), `packages/shared` (`documents`), `apps/web` (pages under `/patients/:id/documents`)
- **Source:** US-018 (#192); prototype approved by the owner on 2026-12-30 (sections "Paciente · Documentos" and its phone version); CFP Resolution 6/2019 (structure of the documents)
- **Related ADRs:** ADR-022, ADR-023

## Problem

A psychologist writes declarations, certificates and reports in a text editor, copying the data of the patient and remembering by heart what CFP Resolution 6/2019 asks of each kind. Nothing tells later what was issued, when, and to whom it was delivered, which the resolution asks to keep for at least five years.

## Users

- **Psychologist with an account:** writes a declaration in a minute between sessions, and a report over days. Answers for what the document says: the app only helps with the structure.
- **Colleague of the same account and platform admin:** never read a document nor its draft (ADR-022, ADR-023).

## Contracts and integrations

Routes created by this spec, with the access rules of SPEC-025 (AC-23), which comes first. The answers carry `Cache-Control: no-store`.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/patients/:id/documents` | The documents and the drafts, the most recent first, without their text |
| GET | `/api/patients/:id/documents/defaults` | What a new one is filled in with: the name, since when and until when the care goes, the days and times, the place of the last document issued, the sessions done and their duration, and the demand (SPEC-025) |
| POST | `/api/patients/:id/documents` | `{ id, type, content }`: a draft, with the `id` made by the screen |
| GET | `/api/patients/:id/documents/:documentId` | One document |
| PUT | `/api/patients/:id/documents/:documentId` | `{ revision, content }`: saves the draft, over the revision it was read in |
| POST | `/api/patients/:id/documents/:documentId/issue` | `{ revision }`: issues it |
| POST | `/api/patients/:id/documents/:documentId/delivery` | `{ date, to, name, protocolSigned, interview, interviewReason }` |

- The kinds are `declaration`, `certificate`, `report`, `assessment` (laudo) and `opinion` (parecer). The parts and the fields of each are in `packages/shared`, as the questions of the anamnesis, and so is the function that makes the text from them: the preview of the screen and what the API stores when issuing come from the same code.
- Issuing stores the whole text, with the name and the CRP of who signs, the place and the date: a later change of a name does not touch it.

Web routes: `/patients/:id/documents`, a tab of the page of the patient; `new`, `new/:type` and `:documentId`, pages of their own; and `:documentId/delivery`, a drawer over the document (SPEC-022).

## Acceptance criteria

Interface texts in pt-BR, as they must appear. In the examples it is 30/12/2026.

**Choosing and writing**

- **AC-1** · Given a patient, when "Documentos" and then "Novo documento" are chosen, then the page lists the five kinds, each with what it is for and its warning ("Não pode citar sintomas nem estados psicológicos.", "Exige avaliação psicológica feita por você.", "Não serve para dar diagnóstico.", "Exige as referências usadas.", "Não resulta de atendimento nem de avaliação. Exige referências."), and "Escrever" opens its form.
- **AC-2** · Given a patient seen on Mondays at 09:00 since 09/03/2026, when a declaration is started, then the name, "Acompanhamento desde" and "Dias e horários" ("às segundas-feiras, das 09:00 às 09:50") come filled in, and the preview beside the form says "Declaro, para comprovação junto à empresa, que Marina Duarte está em acompanhamento psicológico desde 9 de março de 2026, às segundas-feiras, das 09:00 às 09:50, em São Paulo.", "Esta declaração vale por 30 dias." and "São Paulo, 30 de dezembro de 2026.", with the name and the CRP of who signs, following what is typed.
- **AC-3** · Given a care closed, then the declaration has "Acompanhamento até" filled in and says "esteve em acompanhamento psicológico de 9 de março de 2026 a 30 de dezembro de 2026"; with the same day in both, "compareceu a atendimento psicológico em 10 de agosto de 2026".
- **AC-4** · Given a certificate, then its text is a single paragraph, whatever lines were typed in "Condição constatada", with the CID only when informed, "Este atestado vale por 30 dias e não pode ser usado para outra finalidade.", and it is only issued with "Fiz a avaliação psicológica e tenho o registro" marked. A declaration and a certificate, which have no page of preview, ask "Emitir declaração?" or "Emitir atestado?" before they are issued, saying that the text does not change; Enter in a field only saves the draft.
- **AC-5** · Given a report, then it is written in "1. Identificação", "2. Descrição da demanda", "3. Procedimento", "4. Análise" and "5. Conclusão e validade"; an assessment also has "6. Referências"; an opinion has no "Procedimento", asks for "Assunto" and "Sua titulação", and ends with "5. Referências". "Salvar e continuar" stores the draft and opens the next part, and the page says "Rascunho salvo às 10:42.".
- **AC-6** · Given a report or an assessment, then "Encontros" and "Duração de cada um" come from the sessions done, and "Usar como base" copies the demand of the care to an empty "Descrição da demanda", or after what is already there; without a demand recorded it is not offered.
- **AC-7** · Given a draft, when it is saved incomplete, then it is accepted; when it is opened again, it is as it was left. A text over 20,000 characters is refused with "Use até 20.000 caracteres.".
- **AC-8** · Given a draft saved in another tab after being opened here, when it is saved or issued, then the API answers 409 "Este documento foi alterado em outra aba ou aparelho. Copie o que digitou e recarregue a página.", and what was typed is kept.

**Issuing**

- **AC-9** · Given a report complete, when "Ver prévia" is chosen, then the page shows the whole document as it will be, with "Emitir não tem volta" and "Depois de emitido, o texto não muda. Para corrigir, você emite outro."; "Emitir relatório" issues it, and the page shows "Relatório emitido." and "Emitido em 30/12/2026. Para corrigir, emita outro: este continua guardado.".
- **AC-10** · Given a field that is required and empty, when the document is issued, then the API answers 400 with the message of each field, nothing is issued, and the page says what is missing and in which part; without references in an assessment or an opinion, "Sem referências, o documento não pode ser emitido.".
- **AC-11** · Given a document issued, when it is saved or issued again, then the API answers 409 "Este documento já foi emitido e não pode ser alterado." and nothing changes; PATCH and DELETE answer 404.
- **AC-12** · Given a document issued, when the name of the patient, the name of who signed or the care change afterwards, then its text, its place and its date are exactly the ones of the day it was issued.
- **AC-13** · Given the same document sent twice, by a network failure, then it is stored once and answered 200 the second time; of two issues at the same time only one is done.

**Printing and delivering**

- **AC-14** · Given a document issued, when "Imprimir com protocolo" is chosen, then the print has the document and, on a page of its own, "Protocolo de entrega" with the document, the date it was issued, who signs it and lines for name, date and signature; the menu and the buttons are not printed, and the title of the page, which names the PDF, does not have the name of the patient.
- **AC-15** · Given a document issued, when the delivery is saved, then it first asks "Salvar a entrega?", saying that it cannot be changed later and, when not marked, that the protocol was not signed or that there was no interview; given the delivery confirmed, with the date, "Entregue a" and the name of who received it, then the API stores it and answers 201, and the list shows "Entrega registrada.", "Entregue" and "Comprovação junto à empresa. Emitida e entregue em 30/12/2026.", or "Emitida em 28/12/2026 e entregue em 30/12/2026." when the days differ.
- **AC-16** · Given a report or an assessment, when the delivery is recorded without the interview, then "Por que não houve entrevista" is required, and without it the API answers 400 "Escreva por que não houve entrevista devolutiva."; for an opinion the form does not ask about the interview.
- **AC-17** · Given a draft, a document already delivered, a delivery before the issue or in the future, or without who received it, when the delivery is sent, then the API answers 409 "Emita o documento antes de registrar a entrega.", 409 "A entrega deste documento já foi registrada." or 400 with the message of the field, and stores nothing.

**List, access and failures**

- **AC-18** · Given drafts and documents issued, then the list shows the kind, "Rascunho", "Falta entregar" or "Entregue", and, for a draft of a report, "Pedido por Marina Duarte. Começado em 28/12/2026."; with nothing, "Nenhum documento ainda."; and always "Guarda dos documentos" with "Cada documento emitido fica guardado por no mínimo 5 anos, com o protocolo de entrega.".
- **AC-19** · Given a patient of another account, or an `id` that does not exist or is not valid, then every route answers 404 "Paciente não encontrado."; a `documentId` of another patient, 404 "Documento não encontrado."; another member of the same account, 403 "Somente quem acompanha o paciente pode ver os documentos."; a platform admin, 403 "Você não tem acesso a esta área."; without a valid access token, 401 "Entre para continuar.".
- **AC-20** · Given any request or error of these routes, then no log line or error answer carries the content of a document nor the name of the patient.
- **AC-21** · Given a network failure or a 5xx answer, when a document is saved, issued or delivered, then what was typed is kept, with "Algo deu errado. Tente novamente em instantes."; when a page does not load, that message is shown with "Tentar novamente". Leaving with something not saved asks first.

## Out of scope

- The whole record to hand over: SPEC-027.
- A digital signature, sending by e-mail, a file of the signed protocol and attachments: they depend on the storage, to be decided with the deploy.
- Materials and results of psychological tests, which stay out of the system.
- Discarding a draft, copying an issued document into a new one, and correcting a delivery.
- Checking the text for what a document cannot say, such as symptoms in a declaration: the page only warns.

## Risks and questions

The owner ordered on 2026-12-30 the development of the approved prototype without stops, so this spec is implemented while it is in review: the approval comes with the pull request that brings it. What the prototype does not answer was decided as below; none blocks AC-1:

- **A psychologist has to validate the texts** before production, against CFP Resolution 6/2019, together with the adult anamnesis (#177).
- **"Dias e horários" is the phrase of the text** ("às segundas-feiras, das 09:00 às 09:50"), not "Segundas, 09:00" as in the prototype: with a free text the app cannot turn one into the other (AC-2).
- **"Local" is in every kind:** the prototype shows it only in the declaration, but every document ends with the place and the date. It comes from the last one issued, since the account has no address (AC-2).
- **The texts do not assume the gender** of who is in care: "a pedido da própria pessoa" and the name in place of "ela" (AC-4, AC-9).
- **The recommendation of a certificate,** such as five days off, is written in "Condição constatada": the prototype has no field for it (AC-4).
- **The marks of the delivery start empty,** so each is stated by who fills it in; the protocol not signed is accepted and shown (AC-15).
- Depends on SPEC-025 being implemented first.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `193-care-cycle-and-documents`. Tests: `packages/shared/src/documents.test.ts` (shared), `apps/api/src/documents/usual-times.spec.ts` (times), `apps/api/test/documents.e2e-spec.ts` (e2e), `apps/web/src/pages/documents/Documents.test.tsx` (screens).

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | screens · AC-1 | ✅ 👁 |
| AC-2 | shared · AC-2; times · AC-2; e2e · AC-2; screens · AC-2 | ✅ 👁 |
| AC-3 | shared · AC-3; e2e · AC-3 | ✅ |
| AC-4 | shared · AC-4; screens · AC-4 | ✅ |
| AC-5 | shared · AC-5; e2e · AC-5; screens · AC-5 | ✅ 👁 |
| AC-6 | e2e · AC-6; screens · AC-6 | ✅ |
| AC-7 | shared · AC-7; e2e · AC-7; screens · AC-7 | ✅ |
| AC-8 | e2e · AC-8; screens · AC-8 | ✅ |
| AC-9 | shared · AC-9; e2e · AC-9; screens · AC-9 | ✅ 👁 |
| AC-10 | shared · AC-10; e2e · AC-10; screens · AC-10 | ✅ |
| AC-11 | e2e · AC-11 | ✅ |
| AC-12 | e2e · AC-12 | ✅ |
| AC-13 | e2e · AC-13; screens · AC-13 | ✅ |
| AC-14 | screens · AC-14 | ✅ 👁 |
| AC-15 | shared · AC-15; e2e · AC-15; screens · AC-15 | ✅ |
| AC-16 | shared · AC-16; e2e · AC-16; screens · AC-16 | ✅ |
| AC-17 | shared · AC-17; e2e · AC-17; screens · AC-17 | ✅ |
| AC-18 | shared · AC-18; e2e · AC-18; screens · AC-18 | ✅ 👁 |
| AC-19 | e2e · AC-19; screens · AC-19 | ✅ |
| AC-20 | e2e · AC-20 | ✅ |
| AC-21 | screens · AC-21 | ✅ |

- **Checked by eye** in Chrome, at 1280 and 390 px, with made-up data: the list, the kinds, a declaration (only at 390 px), a part and the preview of a report, a document issued and its delivery, with nothing past the side; and the PDF of the browser, with the protocol on a page of its own.
- The form of a declaration and of a certificate also says that the text does not change once issued, since they have no preview step. The "Prévia: documento ainda não emitido." of a printed preview was not checked by eye, nor were the questions before issuing and before saving a delivery.
- The parts of a document are kept in `?part=`, so reloading the page goes back to the same one.
