# SPEC-029 · Prepare the receipts for Receita Saúde

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-019 (#199)
- **Issue:** #205
- **Type:** feat
- **Area:** `apps/api` (`billing` and `accounts` modules), `packages/shared` (rules, file and types), `apps/web` (`/finances`, `/account`, the page of an appointment)
- **Source:** US-019 (#199); prototype approved by the owner on 2026-12-30 (sections "Psicólogo · Financeiro", "Psicólogo · Minha conta" and "Celular · Financeiro"); official layout of the import file (below)
- **Related ADRs:** ADR-022, ADR-023

## Problem

A psychologist who attends as an individual must issue a receipt in Receita Saúde for each payment, and today she types them one by one in the app of Receita Federal. Favo already knows who paid, how much and when (SPEC-007), but not the CPF of who pays, nor which payments already have a receipt.

## Users

- **Psychologist with an account:** a few times a month, on the computer, where she imports the file; checks what is missing on the phone too. Sees only her account (ADR-022).
- **Platform admin:** never sees any of this (ADR-023).

Favo only prepares the file. Checking the data, issuing and cancelling the receipts belong to the psychologist: Favo never talks to Receita Federal.

## Contracts and integrations

Every route requires the access token of who has an account, and takes the account and the person from it. Amounts are text with two decimals.

| Method | Path | Use |
| ------ | ---- | --- |
| GET, PUT | `/api/account/fiscal-data` | `{ taxRegime: 'individual' \| 'company' \| null, cpf }` of the signed-in person |
| GET | `/api/receipts?from=&to=&situation=&page=&size=` | The payments of the period by the **date of the payment**, the newest first, with the totals of each situation and the file waiting to be imported |
| GET, PUT | `/api/receipts/:appointmentId/payer` | Who may pay, and the CPFs of one payment |
| GET | `/api/receipts/files/preview?from=&to=` | What the file of the period would have, and what stays out |
| POST | `/api/receipts/files` | Prepares a file: `{ from, to, description }` |
| GET | `/api/receipts/files/:id`, `/api/receipts/files/:id/content` | The file prepared, and its CSV |
| POST | `/api/receipts/files/:id/confirmation` | "Já importei": marks its payments as issued |

**Situation** of a payment. Only an appointment that is paid, not cancelled and with a fee above zero has one:

| `situation` | Label | When |
| ----------- | ----- | ---- |
| `issued` | Emitido | She said that she imported it |
| `missing_cpf` | Falta CPF | The CPF of who pays or the one of the patient is missing |
| `ready` | Pronto | Neither is missing |

**Who pays:** what was chosen for that payment; without it, what was chosen for the patient; without it, the patient, or the first guardian for who was under 18 on the day of the payment.

**The file** follows the official layout "Recibos do Receita Saúde", checked on 2026-12-30 in three publications of Receita Federal that agree with each other:

- [Formato do arquivo de Escrituração](https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/pagamento/carne-leao/manual/formato-arquivo), updated on 2025-10-21
- [Escrituração do Carnê-Leão](https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/documentos-tecnicos/escrituracao-do-carne-leao), with the model file and its instructions, of 2025-10-20
- [Manual do Receita Saúde, version 2.1](https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/manuais/orientacao-tributaria/receita-saude-2.1.pdf), of October 2025, questions 5, 24 and 25: also the last day to issue late (the last day of February of the next year) and the steps in e-CAC

CSV with `;`, no header, at most 1,000 lines, every payment of the same year, 16 fields per line:

| # | Field | Value |
| - | ----- | ----- |
| 1 | Data do pagamento | `DD/MM/AAAA` |
| 2 | Código do rendimento | `R01.001.001` |
| 3 | Código da ocupação | `255` (Psicólogo) |
| 4 | Valor do pagamento | `180,00`, without a thousands separator |
| 5 | Valor da dedução | empty |
| 6 | Descrição | up to 255 characters |
| 7 | Recebido de | `PF` |
| 8 | CPF do pagador | 11 digits |
| 9 | CPF do beneficiário | 11 digits, of the patient |
| 10 to 13 | CPF não informado, CNPJ, IRRF, valor IRRF | empty |
| 14 | Indicador de recibo | `S` |
| 15 | CPF do profissional | 11 digits, the one that signs in to Carnê-Leão |
| 16 | Registro profissional | empty: allowed for who has one active registration |

The page does not say the encoding; the model file is ISO-8859-1 with CRLF between the lines, and so is this one.

## Acceptance criteria

**Fiscal data**

- **AC-1** · Given "Minha conta", when she opens it, then the section "Dados fiscais" says "Usados só para gerar os recibos do Receita Saúde.", with "Como você atende" ("Pessoa física (CPF)" or "Empresa (CNPJ)") and "Seu CPF"; "Salvar dados fiscais" saves and shows "Dados fiscais salvos.".
- **AC-2** · Given "Pessoa física (CPF)" without a valid CPF, when she saves, then the field says "Informe um CPF válido." and nothing is saved; with "Empresa (CNPJ)" no CPF is asked and the one stored is erased.
- **AC-3** · Given a person who attends through a company, when she opens `/finances`, then there is no tab "Recibos", and the API refuses to prepare a file with 409 "Quem atende por empresa emite nota fiscal, não o recibo do Receita Saúde.".

**List**

- **AC-4** · Given the tab "Recibos" of `/finances` in December 2026, when it opens, then it shows the payments made in December, whatever the day of the session, the newest first, each with the date of the payment, the patient (with "pago por <nome>, <parentesco>" when somebody else pays), the situation and the amount, and the title "27 pagamentos em dezembro".
- **AC-5** · Given these payments, when the list is shown, then "Prontos para emitir", "Falta CPF" and "Emitidos" show the amount and the number of payments of each situation ("Nenhum pagamento" for zero), added up as exact decimals.
- **AC-6** · Given an appointment not paid, without a charge, or cancelled, when the period is read, then it is neither in the list nor in the totals.
- **AC-7** · Given the filter "Situação", when she chooses one, then only the payments in it are listed and the totals stay the same; the list has pages as every other one.
- **AC-8** · Given a period in 2026, when the tab opens, then it says "O recibo deve ser emitido na data do pagamento. Os de 2026 ainda são aceitos até 28/02/2027." (29/02 in a leap year), with a link "Dados fiscais" to "Minha conta".
- **AC-9** · Given a period without payments, then the list says "Nenhum pagamento neste período."; given a failure to load, it says so with "Tentar novamente", and never totals of zero.

**CPF**

- **AC-10** · Given an adult patient with a CPF, when a session is paid, then it is "Pronto", paid by the patient; for a patient under 18 on that day, the payer is the first guardian and it is "Falta CPF" until the CPF is given.
- **AC-11** · Given a payment with "Falta CPF", when she chooses "Completar CPF", then a window shows the name and the age of the patient, "A Receita pede o CPF de quem paga e o de quem é atendido.", "Quem paga" (the patient and the guardians), "CPF de quem paga" (only when it is not the patient), "CPF do paciente" and "Usar nos próximos recibos deste paciente", checked; "Salvar" shows "CPF salvo." and the payment becomes "Pronto".
- **AC-12** · Given that option checked, when it is saved, then the payer is also the one of the other payments of that patient not issued yet and without a choice of their own; unchecked, only of this one. The CPF of the patient goes to their registration in both cases.
- **AC-13** · Given a CPF that is not valid, then its field says "Informe um CPF válido."; given a CPF of another patient of the account, "Já existe um paciente com este CPF."; given a payer who is not of this patient, the API answers 400 "Escolha quem paga.". Nothing is saved in any of them.
- **AC-14** · Given a payment already issued, when its payer is changed, then the API answers 409 "O recibo deste pagamento já foi emitido.".

**File**

- **AC-15** · Given ready payments in the period, when she chooses "Gerar arquivo", then a window shows how many receipts and their total, the first and the last day of payment, each payment that stays out with what it lacks (five at most, and "E mais 3."), "Descrição no recibo" ("Atendimento psicológico" at first, with "Não escreva nada sobre o conteúdo das sessões."), her name and CRP, and "Sua responsabilidade". Without a ready payment, there is no button.
- **AC-16** · Given that window, when she chooses "Baixar arquivo", then the browser saves `recibos-dezembro-2026.csv` (with another period, `recibos-2026-12-01-a-2026-12-15.csv`), with a line per ready payment, the oldest first, exactly as in the layout above, and the page "Falta importar na Receita" opens with the five steps, which say what to do when Receita refuses the file: correct the CPF in "Recibos", with the link, and make another.
- **AC-17** · Given a description that is empty, over 255 characters, or with `;`, quotes, a line break or a character the file cannot hold, then the field says "Use até 255 caracteres, sem ponto e vírgula, aspas ou símbolos especiais.".
- **AC-18** · Given her own CPF missing, when the window opens, then it asks for it with a link to "Dados fiscais" of "Minha conta" in place of the button, and the API answers 409 "Informe seu CPF em Dados fiscais antes de gerar o arquivo.".
- **AC-19** · Given ready payments of two years or over 1,000 in the period, when the file is asked for, then the API answers 409 "Gere um arquivo para cada ano." or "O arquivo aceita até 1.000 recibos. Escolha um período menor."; given none, "Nenhum pagamento pronto neste período.".
- **AC-20** · Given a file already prepared, when she chooses "Baixar de novo", then the content is the same, even if a CPF was changed meanwhile.
- **AC-21** · Given a file not confirmed, when the tab "Recibos" opens, then a notice says "Falta importar na Receita" and leads back to its page, so that she does not import the same payments twice.

**Issued**

- **AC-22** · Given the page of the file, when she chooses "Já importei os 7 recibos", then "Confirmar importação" asks, with "Os 7 pagamentos passam a constar como emitidos e não entram em outro arquivo.", "Já importei" and "Voltar"; confirmed, its payments become "Emitido", the tab "Recibos" opens and says "7 recibos marcados como emitidos."; a payment undone or changed since the file was made is not marked.
- **AC-23** · Given an issued payment, when she undoes it in the page of the appointment, then the question says "O recibo deste pagamento já foi emitido. Desfazer aqui não cancela o recibo: cancele-o também no Receita Saúde.", and, undone, it is no longer issued; cancelling that appointment warns the same way, and so does cancelling the following ones of its series or, by a block, the ones inside it (SPEC-030), with how many have a receipt. Another date of payment is refused with 409 "O recibo deste pagamento já foi emitido com esta data. Para mudar, desfaça o pagamento e cancele o recibo no Receita Saúde.".

**Access and secrecy**

- **AC-24** · Given the payments and files of another account, or an id that does not exist, when any route is called, then the list does not have them and the others answer 404; a file belongs only to who prepared it. Given a member of the account who does not own it, when she asks what a file would have, prepares or confirms one, then the API answers 403 "Só quem é responsável pela conta prepara e confirma os arquivos dos recibos.".
- **AC-25** · Given no valid access token, then every route answers 401; given the platform admin, 403.
- **AC-26** · Given any request or error of these routes, then no line of the log carries a name, a CPF or an amount, the file carries nothing of the record nor the names, and its answer is not kept by the browser (`Cache-Control: no-store`).

## Out of scope

- Issuing, cancelling or reading receipts in Receita Federal; keeping their numbers.
- Another payer than the patient and the guardians: who pays for an adult is registered as a guardian.
- Marking one receipt as issued by hand, and taking the mark away without undoing the payment.
- The new layout of `/finances` (month as the title, side panel) and the switches "Como você usa o Favo" of the same prototype.

## Risks and questions

Implemented while in review, by the owner's order of 2026-12-30. Decided by the agent where the prototype does not answer; none blocks a criterion:

- **The file was not tried in the real Carnê-Leão**, which needs a gov.br account of a psychologist. Before announcing it, someone should import one line with "Analisar Arquivo", which only checks it.
- The registration number is left empty, as the layout allows for who has one active registration. Who has two (as psychologist and in another council) may need it: the format Receita expects of a CRP is not published.
- The list shows the notice of a file not confirmed (AC-21): the prototype has no way back to that page, and importing twice duplicates the receipts.
- "Corrigir CPF" is offered for a payment that is ready too, since a valid CPF may be the one of another person.
- The CPF of a guardian is kept with the choice of who pays, not in the registration, where the prototype has no field for it.
- An appointment paid and then cancelled leaves the list, as it leaves the totals of SPEC-007 (AC-14), even with a receipt issued: hence the warning (AC-23).
- Undoing a payment erases the payer chosen only for it and its mark of issued: paid again, it starts over.
- **Only the owner of the account prepares and confirms a file (AC-24):** it has every payment of the account, with the CPF of who prepares it as the professional, and an appointment does not say who attended. An account with more than one psychologist, which cannot be made yet, needs that first, and its screens still show "Gerar arquivo" to the others.
- The notice of AC-21 looks only at the last file of who is signed in: a newer one takes the place of one never confirmed.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `205-receipts-hours-and-reminders`. Tests: `apps/api/test/receipts.e2e-spec.ts` (e2e), `packages/shared/src/receipts.test.ts` (shared), `apps/web/src/pages/finances/Receipts.test.tsx` (web), `apps/web/src/pages/account/FiscalDataForm.test.tsx` (account), `apps/web/src/pages/schedule/AppointmentPayment.test.tsx` (appointment), `apps/web/src/pages/schedule/ScheduleBlocks.test.tsx` (blocks), `apps/web/src/pages/account/AccountPage.test.tsx` (page).

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | e2e · AC-1; shared · AC-1; account · AC-1 | ✅ |
| AC-2 | e2e · AC-2; shared · AC-2; account · AC-2 | ✅ |
| AC-3 | e2e · AC-3; web · AC-3 | ✅ |
| AC-4 | e2e · AC-4; web · AC-4 | ✅ |
| AC-5 | e2e · AC-5; web · AC-5 | ✅ |
| AC-6 | e2e · AC-6 | ✅ |
| AC-7 | e2e · AC-7; shared · AC-7; web · AC-7 | ✅ |
| AC-8 | shared · AC-8; web · AC-8; page · AC-8 | ✅ |
| AC-9 | web · AC-9 | ✅ |
| AC-10 | e2e · AC-10 | ✅ |
| AC-11 | e2e · AC-11; shared · AC-11; web · AC-11 | ✅ |
| AC-12 | e2e · AC-12 | ✅ |
| AC-13 | e2e · AC-13; shared · AC-13; web · AC-13 | ✅ |
| AC-14 | e2e · AC-14 | ✅ |
| AC-15 | e2e · AC-15; shared · AC-15; web · AC-15 | ✅ |
| AC-16 | e2e · AC-16; web · AC-16 | ✅ |
| AC-17 | e2e · AC-17; shared · AC-17; web · AC-17 | ✅ |
| AC-18 | e2e · AC-18; web · AC-18 | ✅ |
| AC-19 | e2e · AC-19; web · AC-19 | ✅ |
| AC-20 | e2e · AC-20; web · AC-20 | ✅ |
| AC-21 | e2e · AC-21; web · AC-21 | ✅ |
| AC-22 | e2e · AC-22; web · AC-22 | ✅ |
| AC-23 | e2e · AC-23; shared · AC-23; appointment · AC-23; blocks · AC-23 | ✅ |
| AC-24 | e2e · AC-24; web · AC-24 | ✅ |
| AC-25 | e2e · AC-25 | ✅ |
| AC-26 | e2e · AC-26 | ✅ |
