# SPEC-007 · Set the fee and record the payment of an appointment

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-15
- **Date:** 2026-12-15
- **User story:** US-004 (#14)
- **Issue:** #46
- **Type:** feat
- **Area:** `apps/api` (`appointments` module of SPEC-005), `packages/shared` (fee and payment schemas), `apps/web` (appointment form and page)
- **Source:** US-004 (#14); rules of the prototype `psycho`
- **Related ADRs:** ADR-022, ADR-023

## Problem

The psychologist charges per session and needs to know which ones were paid. The schedule (SPEC-005) says when each session happens, but not how much it costs nor whether the patient paid, so she keeps that apart, on paper or in a spreadsheet. The prototype `psycho` had a fee and a payment status, but no payment date, and the same status said both "not paid" and "session cancelled".

## Users

- **Psychologist with an account:** sets the fee when scheduling and records payments after the sessions, often on a phone. Sees and changes only the appointments of her own account (ADR-022).
- **Platform admin:** never sees appointments, fees or payments of a patient (ADR-023). The role does not exist yet (US-008), so the rule is proven through another account.

## Contracts and integrations

The first three routes exist since SPEC-005 and gain fields; the others are created by this spec in `apps/api`. All require the access token (SPEC-002), and the account is always the one of the token.

| Method | Path | Use |
| ------ | ---- | --- |
| POST | `/api/appointments` | SPEC-005, with the optional `fee`; in a series, every session gets it |
| GET | `/api/appointments` | SPEC-005; each appointment also carries `fee`, `paymentStatus` and `paidOn` |
| GET | `/api/appointments/:id` | SPEC-005; the same three fields |
| PUT | `/api/appointments/:id/fee` | Changes the fee (`{ fee, scope }`): `scope` is `this` or `following`, with the meaning of SPEC-006 |
| PUT | `/api/appointments/:id/payment` | Marks as paid, or corrects the date of a payment (`{ paidOn }`) |
| DELETE | `/api/appointments/:id/payment` | Undoes the payment |

In the API an amount is text with two decimals and a dot (`"180.00"`), never a JSON number, and is stored as an exact decimal. `fee` is `null` when not informed. `paidOn` is a date (`YYYY-MM-DD`) or `null`.

**Payment status**, calculated by the API and never sent by the client:

| `paymentStatus` | Label | When |
| --------------- | ----- | ---- |
| `cancelled` | Cancelado | The appointment is cancelled, whatever else was recorded |
| `paid` | Pago | The appointment is scheduled and has a payment date |
| `pending` | Pendente | The appointment is scheduled and has no payment date |

**Fields**

| Field (screen) | Rule | Message when it fails |
| -------------- | ---- | --------------------- |
| Valor (R$) | Optional; from 0 to 99.999,99 with at most two decimals. The screen accepts "180", "180,5", "180,00" and "1.234,56" | "Informe um valor de R$ 0,00 a R$ 99.999,99." |
| Data do pagamento | Required to mark as paid; a real date, not after today in Brasília | "Informe uma data de pagamento válida, até hoje." |

## Acceptance criteria

**Fee**

- **AC-1** · Given the form of `/schedule/new` with a patient, a date and a time, when the psychologist types "180,00" in "Valor (R$)" and saves, then the API receives `fee: "180.00"`, answers 201 with `fee: "180.00"`, `paymentStatus: "pending"` and `paidOn: null`, and `/schedule/<id>` shows "R$ 180,00" and "Pendente".
- **AC-2** · Given a series of 10 sessions with the fee "180,00", when it is scheduled, then the 10 appointments have the fee "180.00" and are pending.
- **AC-3** · Given the form with "Valor (R$)" empty, when it is saved, then the appointment is created with `fee: null` and its page shows "Valor não informado"; the appointments that existed before this spec are shown the same way.
- **AC-4** · Given an appointment of "R$ 180,00", when the psychologist chooses "Alterar valor", types "200" and saves, then the API stores "200.00" and the page shows "R$ 200,00" and "Valor atualizado.".
- **AC-5** · Given the 4th of 10 sessions of a series, when the fee is changed to "200,00" with "Este e os seguintes", then the 4th to the 10th get "200.00", the 1st to the 3rd keep their fee, and the screen shows "Valor atualizado em 7 atendimentos.".
- **AC-6** · Given "Este e os seguintes" on a series in which some of the following sessions are paid or cancelled, when the fee is changed, then those keep their fee, only the pending ones change, and the number on the screen counts only the changed ones.
- **AC-7** · Given a paid appointment, when a change of its fee is sent, then the API answers 409 "Desfaça o pagamento para alterar o valor." and changes nothing; on the screen, a paid appointment does not show "Alterar valor".

**Payment**

- **AC-8** · Given a pending appointment with a fee, when the psychologist chooses "Marcar como pago", then the screen asks "Data do pagamento" with today's date in Brasília filled in, and nothing is sent until she confirms.
- **AC-9** · Given that question with the date 2026-12-14, when she confirms, then the API stores `paidOn: "2026-12-14"`, answers `paymentStatus: "paid"`, and the page shows "Pago em 14/12/2026" and "Pagamento registrado.".
- **AC-10** · Given a paid appointment, when she chooses "Desfazer pagamento" and confirms, then the API clears the payment date, and the page shows "Pendente" and "Pagamento desfeito.".
- **AC-11** · Given an appointment that has not happened yet, when it is marked as paid today, then the API accepts it: a session may be paid in advance.
- **AC-12** · Given an appointment without a fee, when a payment is sent, then the API answers 409 "Informe o valor antes de registrar o pagamento." and changes nothing; on the screen, "Marcar como pago" is not shown while there is no fee.
- **AC-13** · Given a scheduled appointment with the fee "0,00", when it is shown, then it says "Sem cobrança" in place of the amount and of the payment status, and does not offer "Marcar como pago"; a payment sent to the API answers 409 "Este atendimento não tem cobrança.".
- **AC-14** · Given a cancelled appointment, paid or not, when it is read, then `paymentStatus` is `cancelled` and the page shows "Cancelado", with the payment date still stored; a change of its fee or payment answers 409 "Este atendimento foi cancelado e não pode ser alterado." and changes nothing.
- **AC-15** · Given the week or day view of `/schedule`, when it shows appointments with a fee above zero, then each one carries its payment label: "Pago", "Pendente" or "Cancelado".

**Errors and access**

- **AC-16** · Given a fee that is negative, above 99.999,99, with three decimals or not a number, when it is saved in the form or in "Alterar valor", then "Informe um valor de R$ 0,00 a R$ 99.999,99." appears under the field, nothing is sent and what was typed is kept; the API answers 400 with the same message for the same data, and also for a JSON number.
- **AC-17** · Given a payment date that is empty, not real or after today in Brasília, when it is confirmed, then "Informe uma data de pagamento válida, até hoje." appears under the field and nothing is sent; the API answers 400 with the same message.
- **AC-18** · Given a browser in Lisbon at 2026-12-16T01:00:00Z, when "Marcar como pago" is chosen, then the date filled in is 15/12/2026, and the API rejects 2026-12-16: "today" is the day in Brasília.
- **AC-19** · Given an appointment of another account, or an id that does not exist or is not valid, when its fee or payment is changed, then the API answers 404 "Atendimento não encontrado." and changes nothing.
- **AC-20** · Given no valid access token, when any of these routes is called, then the API answers 401 "Entre para continuar." (SPEC-002).
- **AC-21** · Given a `paymentStatus`, a `paidOn` or an account id sent in the body of `POST /api/appointments` or of the fee change, when it is applied, then they are ignored: the payment only changes through its own routes.
- **AC-22** · Given a network failure or a 5xx answer while saving a fee or a payment, when it happens, then the screen shows "Algo deu errado. Tente novamente em instantes.", keeps what was typed and the appointment stays as it was.
- **AC-23** · Given any error of these routes, then no log line or error answer carries the patient's name, the notes, the fee or the payment date.

## Out of scope

- Totals of the month and of each patient, the list of unpaid appointments and the filter by payment status: SPEC-008, of the same story.
- Partial payments, several payments for one session, discounts and packages: an appointment is paid in full or not.
- The payment method (Pix, cash, card), receipts, invoices and online payment.
- A default fee per patient: the fee is typed when scheduling, once for a whole series.
- Charging for a missed session: a session to be charged stays scheduled instead of being cancelled.

## Risks and questions

Proposed by the agent and kept by the owner at the approval (2026-12-15); none blocks a criterion:

- The fee is optional, because the appointments already scheduled have none and the psychologist may not know it yet (AC-3). Alternative: required in new appointments.
- A cancelled appointment that was paid leaves the totals, as the story asks, but its payment date stays stored (AC-14). If she keeps the money of a late cancellation, she leaves the session scheduled.
- "Este e os seguintes" does not touch paid sessions (AC-6), so a price increase never rewrites what was already received.
- Depends on SPEC-005 (PR #41). The `scope` choice and cancelled appointments come with SPEC-006, which should be implemented first.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `46-set-the-fee-and-record-the-payment` (#46). API in `apps/api/test/payments.e2e-spec.ts` (e2e), rules in `packages/shared/src/payments.test.ts` (shared), screens in `apps/web/src/pages/schedule/AppointmentPayment.test.tsx` (web), `AppointmentFormPage.test.tsx` (form) and `SchedulePage.test.tsx` (schedule).

| Criterion | Test | Status |
| --------- | ---- | ------ |
| AC-1 | e2e · AC-1; shared · AC-1 (10); web · AC-1; form · SPEC-007 AC-1 | ✅ |
| AC-2 | e2e · AC-2 | ✅ |
| AC-3 | e2e · AC-3; shared · AC-3; web · AC-3 | ✅ |
| AC-4 | e2e · AC-4; shared · AC-4; web · AC-4 | ✅ |
| AC-5 | e2e · AC-5; web · AC-5 | ✅ |
| AC-6 | e2e · AC-6 | ✅ |
| AC-7 | e2e · AC-7; web · AC-7 (2) | ✅ |
| AC-8 | web · AC-8 | ✅ |
| AC-9 | e2e · AC-9; web · AC-9 | ✅ |
| AC-10 | e2e · AC-10; web · AC-10 | ✅ |
| AC-11 | e2e · AC-11 | ✅ |
| AC-12 | e2e · AC-12; web · AC-12 | ✅ |
| AC-13 | e2e · AC-13; shared · AC-13 (3); web · AC-13 (2) | ✅ |
| AC-14 | e2e · AC-14 (4); web · AC-14 | ✅ |
| AC-15 | e2e · AC-15; schedule · SPEC-007 AC-15 | ✅ |
| AC-16 | e2e · AC-16 (10); shared · AC-16 (12); web · AC-16; form · SPEC-007 AC-16 | ✅ |
| AC-17 | e2e · AC-17 (3); shared · AC-17 (5); web · AC-17 (2) | ✅ |
| AC-18 | shared · AC-18; web · AC-18 | ✅ |
| AC-19 | e2e · AC-19 (9) | ✅ |
| AC-20 | e2e · AC-20 (3) | ✅ |
| AC-21 | e2e · AC-21 | ✅ |
| AC-22 | web · AC-22 (5) | ✅ |
| AC-23 | e2e · AC-23 (5) | ✅ |

Notes:

- An empty "Valor (R$)" in "Alterar valor" takes the fee out (`fee: null`); a body without `fee` answers 400.
- "1.234" is read as one thousand two hundred and thirty-four, as Brazilians write it.
- The screen corrects a payment date by undoing the payment and recording it again; `PUT /payment` on a paid appointment also corrects it.
