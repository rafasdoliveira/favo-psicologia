# SPEC-025 · Follow the care from the contract to the closing

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-018 (#192)
- **Issue:** #193
- **Type:** feat
- **Area:** `apps/api` (new `care` module; `appointments`, `records`, `home`), `packages/shared` (`care`), `apps/web` (pages under `/patients/:id/care`, page of the appointment, page of the patient, `/home`)
- **Source:** US-018 (#192); prototype approved by the owner on 2026-12-30 (sections "Paciente · Acompanhamento" and its phone version); code of `apps/api` and `apps/web` (checked on 2026-12-30)
- **Related ADRs:** ADR-022, ADR-023
- **Changes earlier specs:** "Marcar como inativo" and "Reativar" leave the page of the patient (SPEC-004, AC-7 and AC-9; SPEC-022, AC-25): closing the care makes the patient inactive, and "Retomar acompanhamento" makes them active; a missed session cannot be rescheduled or cancelled (SPEC-006), nor have a progress note (SPEC-011)

## Problem

What was agreed with a patient, what they work on, the sessions they missed, the referrals and how the care ended are nowhere in the app: a patient is only marked as inactive, without saying when or why. The psychologist charges a missed session from memory of what was agreed, and Resolution CFP 001/2009 asks the record to have the demand, the goals, the referral and the closing.

## Users

- **Psychologist with an account:** writes the contract and the goals at the start, reviews them now and then, records a missed session right after it, and closes once. On the computer or the phone.
- **Colleague of the same account:** never reads or writes the care of a patient followed by someone else.
- **Platform admin:** never sees any of it (ADR-023).

## Contracts and integrations

Routes created by this spec, with the access token of who has an account. The user and the account are always the ones of the token. The answers carry `Cache-Control: no-store`.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/patients/:id/care` | Everything of the care, in one answer |
| POST | `/api/patients/:id/care/contracts` | `{ version, form, date, fee, frequency, modality, missedCharged, notice, other }`: the next version, over the one it was read in (0 for none) |
| POST | `/api/patients/:id/care/goals` | `{ version, demand, goals, reviewOn }`: idem |
| POST | `/api/patients/:id/care/referrals` | `{ id, area, date, professional, reason, continues }`, with the `id` made by the screen |
| POST | `/api/patients/:id/care/closing` | `{ reason, date, summary, cancelUpcoming }`: closes the care and makes the patient inactive |
| POST | `/api/patients/:id/care/resumption` | Resumes the care and makes the patient active |
| PUT | `/api/appointments/:id/missed` | `{ notified, charge }`: the patient missed the session |
| DELETE | `/api/appointments/:id/missed` | Undoes it |

- The care has an owner: who first wrote in it, or who started the anamnesis. The anamnesis of a patient whose care is of another psychologist is refused in the same way.
- An appointment gains `missed`: `unnotified`, `notified` or null. Without a charge its fee becomes zero, so the finances (SPEC-008) need no other rule; undoing gives back the fee it had.
- `/api/home` gains `reviews`, the patients whose current goals reached the date to review.

Web routes: `/patients/:id/care` and, below it, `contract`, `goals`, `referral` and `closing`, one form each, in the drawer of SPEC-022 over the tab.

## Acceptance criteria

Interface texts in pt-BR, as they must appear. In the examples it is 30/12/2026.

**Starting**

- **AC-1** · Given an active patient without a session done, a contract or goals, when "Acompanhamento" is opened from the page of the patient, then it shows "Para começar" with "0 de 3 feitos" and the steps "Contrato", "Demanda e objetivos" and "Anamnese", with "Registrar contrato", "Definir objetivos" and "Iniciar anamnese".
- **AC-2** · Given the form of the contract, when it opens for the first time, then it has "Escrito", today, "Semanal", "Presencial", "É cobrada" and "24 horas antes"; when it is saved with 180 reais, then the API stores version 1 and answers 201, the page shows "Contrato registrado." and the step says "Escrito, 30/12/2026. R$ 180,00 por sessão, semanal." and "Registrado", with "1 de 3 feitos".
- **AC-3** · Given the demand and the goals written, with 30/06/2027 in "Rever em", when they are saved, then the API stores version 1, and the page shows "Objetivos salvos." and the step "Definidos em 30/12/2026. Rever em 30/06/2027."; "Rever em" may be empty.
- **AC-4** · Given a contract without a fee, with an unreal date or a choice that does not exist, or goals without the demand or without the goals, when they are sent, then the API answers 400 with the message of each field and stores nothing, and the form shows it under the field and keeps what was typed.

**The history**

- **AC-5** · Given a patient with a session done, when the care opens, then "História do acompanhamento" lists, by date, "Primeiro atendimento", each contract, each goals, each missed session and each referral, and ends with "Em acompanhamento"; beside it are "Objetivos atuais", with the text and the date to review, and "Contrato", with "R$ 180,00 por sessão" and "Semanal. Falta sem aviso é cobrada.", or how to record them when there is none: neither is mandatory.
- **AC-6** · Given a contract or goals already saved, when they are changed and saved with "Salvar nova versão", then the API stores the next version, the earlier one stays exactly as it was, and both are in the history, the later ones as "Contrato revisto" and "Objetivos revistos", each with "Ver versão completa".
- **AC-7** · Given nothing changed in the form of a contract or of goals already saved, when it is sent, then the API answers 400 "Nada foi alterado." and creates no version.
- **AC-8** · Given a contract or goals saved in another tab after being opened here, when they are sent, then the API answers 409 "O acompanhamento foi alterado em outra aba ou aparelho. Copie o que digitou e recarregue a página." and stores nothing; of two versions sent at the same time only one is stored.
- **AC-9** · Given sessions already started without a progress note, not cancelled nor missed, then "Sem registro" shows how many and leads to the most recent ("Ver 14 de dezembro"); without any, or with missed ones, "Presença" shows "Nenhuma falta", "1 falta" or "2 faltas".

**Missed session**

- **AC-10** · Given a session already started, not cancelled, without a progress note, when "Paciente faltou" is chosen, then the question "Marina Duarte faltou?" says what the contract says ("No contrato, a falta sem aviso é cobrada." or "No contrato, a falta sem aviso não é cobrada."; without a contract, "Nenhum contrato registrado.") and offers "Sem aviso, cobrar" and "Com aviso, não cobrar"; when the contract does not charge it, also "Sem aviso, não cobrar".
- **AC-11** · Given "Sem aviso, cobrar", then the situation is "Faltou sem aviso", the fee stays pending, and the page shows "Falta registrada." and "Desfazer falta", without "Escrever evolução", "Remarcar" nor "Cancelar atendimento"; the history of the care has "Falta sem aviso" and "Sessão cobrada.".
- **AC-12** · Given "Com aviso, não cobrar", then the situation is "Faltou com aviso", the payment says "Sem cobrança", the session leaves what is owed in the finances, and the history has "Falta com aviso" and "Sessão não cobrada.".
- **AC-13** · Given a missed session, when "Desfazer falta" is chosen, then the session is again "Agendado", with the fee it had before, and leaves the history.
- **AC-14** · Given a session cancelled, not started or with a progress note, or one paid when the miss is not charged, when the miss is sent, then the API answers 409 with "Este atendimento foi cancelado e não pode ser alterado.", "Este atendimento ainda não começou.", "Este atendimento já tem uma evolução." or "Desfaça o pagamento para alterar o valor.", and nothing changes.
- **AC-15** · Given a missed session, when it is rescheduled or cancelled, alone or with its series, then the API answers 409 "Desfaça a falta para alterar o atendimento."; it is not among the sessions a progress note can be linked to nor in "Evoluções a escrever" of `/home`.

**Referral, closing and resuming**

- **AC-16** · Given a referral to "Psiquiatria", with a date up to today and a reason, when it is saved, then the API stores it and answers 201, and the history has "Encaminhamento para psiquiatria" with the reason and, when "O acompanhamento comigo continua" is not marked, "Sem continuidade do acompanhamento comigo."; the same referral sent twice is stored once and answers 200. Without a reason, or with a date to come, the API answers 400.
- **AC-17** · Given 360 reais pending and the form to close, then it says "R$ 360,00 pendentes" and "O encerramento não apaga a cobrança. Ela continua no Financeiro."; with nothing pending it says nothing about it.
- **AC-18** · Given a closing with the reason "Objetivos alcançados", a date up to today and the summary, with "Cancelar os atendimentos já agendados" marked, when it is saved, then the API closes the care, makes the patient inactive and cancels the sessions still to come, all or nothing; the ones already started stay. Not marked, they stay in the schedule. Without a reason, a summary or a valid date, the API answers 400 and nothing changes.
- **AC-19** · Given a care closed, then the page shows "Acompanhamento encerrado" in the history, "Encerrado em 30/12/2026" with "Saiu da lista de pacientes ativos. O prontuário continua guardado.", what is pending and the presence, with "Retomar acompanhamento" and no other action; a contract, goals, a referral or another closing sent to the API answers 409 "O acompanhamento está encerrado. Retome para registrar.".
- **AC-20** · Given a care closed, or a patient made inactive before this spec, when "Retomar acompanhamento" is chosen, then the patient is active again, the history keeps the closing and gains "Acompanhamento retomado", and the page shows "Acompanhamento retomado."; one already active stays as it is.
- **AC-21** · Given the page of the patient, then "Marcar como inativo" and "Reativar" are no longer in it; the tab "Acompanhamento", after "Visão geral", says how it stands ("Em acompanhamento", "Encerrado em 30/12/2026" or "Inativo").

**Start page, access and failures**

- **AC-22** · Given goals to review up to today of an active patient, when `/home` opens, then "Objetivos a rever" lists the patient, with the date, and opens their care; an earlier version, a closed care and a date to come do not count, and with none the list is not shown.
- **AC-23** · Given a patient of another account, or an `id` that does not exist or is not valid, then every route of the care answers 404 "Paciente não encontrado.", and the ones of the missed session 404 "Atendimento não encontrado."; another member of the same account gets 403 "Somente quem acompanha o paciente pode ver o acompanhamento." in the care; a platform admin, 403 "Você não tem acesso a esta área."; without a valid access token, 401 "Entre para continuar.".
- **AC-24** · Given any version, referral or closing, when PUT, PATCH or DELETE is called on it, then the API answers 404 and nothing changes.
- **AC-25** · Given any request or error of these routes, then no log line or error answer carries what was written nor the name of the patient.
- **AC-26** · Given a network failure or a 5xx answer, when the care loads, then it says "Algo deu errado. Tente novamente em instantes." with "Tentar novamente"; when a form is saved, what was typed is kept. Leaving a form with something typed asks first.

## Out of scope

- The psychological documents (SPEC-026) and the whole record to hand over (SPEC-027).
- Files attached to the contract, such as its signed copy: they depend on the storage, to be decided with the deploy.
- A model of contract, its printing and its signature.
- Charging by itself what the contract says, or taking the fee of a new session from it.
- Correcting or deleting a referral or a closing.
- The tabs and the new header of the page of the patient, drawn in the same prototype: they come with the new layout of the areas.

## Risks and questions

The owner ordered on 2026-12-30 the development of the approved prototype without stops, so this spec is implemented while it is in review: the approval comes with the pull request that brings it. What the prototype does not answer was decided as below; none blocks AC-1:

- **"Para começar" gives place to the history** once a session was done, the three steps are finished or something else was recorded: neither the contract nor the goals are mandatory, so they cannot hold the page (AC-1, AC-5).
- **Closing is also offered in "Para começar",** which the prototype does not draw: without "Marcar como inativo", it is the only way out for who gave up before the first session (AC-21).
- **Three ways to record a miss, not four (AC-10):** with notice and charged is done with "Alterar valor" afterwards.
- **The options the prototype does not list** were proposed: frequencies (weekly, twice a week, every two weeks, monthly, no fixed frequency), modalities (in person, online, both), areas of referral and reasons of closing, each with "outro".
- **The route `PATCH /api/patients/:id/status` stays** without a screen that uses it; it does not touch the closing, and goes with the retention policy (#98) or earlier.
- **A referral or a closing written wrong** stays: she can only resume and close again, or refer again. To be decided with the retention policy (#98), as the note of the wrong patient (SPEC-012).
- **A missed session belongs to the schedule:** any member of the account who can cancel a session can say it was missed, or undo it; only the care itself is of who follows the patient (AC-23).

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `193-care-cycle-and-documents`. Tests: `packages/shared/src/care.test.ts` (shared), `apps/api/test/care.e2e-spec.ts` (care e2e), `apps/api/test/missed-sessions.e2e-spec.ts` (missed e2e), `apps/web/src/pages/care/CarePage.test.tsx` (page), `apps/web/src/pages/care/CareForms.test.tsx` (forms), `apps/web/src/pages/schedule/MissedSession.test.tsx` (session), `apps/web/src/hooks/mutations/useCareMutations.test.tsx` (hooks), `apps/web/src/pages/patients/PatientLayout.test.tsx` (patient), `apps/web/src/pages/home/HomePage.test.tsx` (home).

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | care e2e · AC-1; page · AC-1 | ✅ |
| AC-2 | shared · AC-2; care e2e · AC-2; page · AC-2; forms · AC-2 | ✅ |
| AC-3 | shared · AC-3; care e2e · AC-3; page · AC-3; forms · AC-3 | ✅ |
| AC-4 | shared · AC-4; care e2e · AC-4; forms · AC-4 | ✅ |
| AC-5 | care e2e · AC-5; page · AC-5 | ✅ 👁 |
| AC-6 | shared · AC-6; care e2e · AC-6; page · AC-6; forms · AC-6 | ✅ |
| AC-7 | care e2e · AC-7; forms · AC-7 | ✅ |
| AC-8 | care e2e · AC-8; forms · AC-8 | ✅ |
| AC-9 | care e2e · AC-9; page · AC-9 | ✅ |
| AC-10 | shared · AC-10; session · AC-10 | ✅ |
| AC-11 | missed e2e · AC-11; page · AC-11; session · AC-11 | ✅ |
| AC-12 | missed e2e · AC-12; session · AC-12 | ✅ |
| AC-13 | missed e2e · AC-13; session · AC-13 | ✅ |
| AC-14 | shared · AC-14; missed e2e · AC-14; session · AC-14 | ✅ |
| AC-15 | missed e2e · AC-15 | ✅ |
| AC-16 | shared · AC-16; care e2e · AC-16; page · AC-16; forms · AC-16 | ✅ |
| AC-17 | care e2e · AC-17; forms · AC-17 | ✅ |
| AC-18 | shared · AC-18; care e2e · AC-18; forms · AC-18; hooks · AC-18 | ✅ |
| AC-19 | care e2e · AC-19; page · AC-19; forms · AC-19 | ✅ |
| AC-20 | shared · AC-20; care e2e · AC-20; page · AC-20 | ✅ |
| AC-21 | patient · AC-21; page · AC-19, AC-20 | ✅ |
| AC-22 | care e2e · AC-22; home · AC-22 | ✅ |
| AC-23 | care e2e · AC-23; missed e2e · AC-23; page · AC-23 | ✅ |
| AC-24 | care e2e · AC-24 | ✅ |
| AC-25 | care e2e · AC-25 | ✅ |
| AC-26 | page · AC-26; forms · AC-26 | ✅ |

- **Checked by eye** in Chrome, at 1280 and 390 px, with made-up data: the start, a care going on and a closed one, the four forms in the drawer and the question of a missed session, with nothing past the side.
- A revised contract is in the history on the day it was saved; the grid of the schedule does not mark a missed session.
