# SPEC-022 · Find and update patients without leaving the page

- **Status:** in review
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** —
- **Date:** 2026-12-30
- **User story:** US-017 (#189)
- **Issue:** #196
- **Type:** feat
- **Area:** `apps/web` (`components/ui`, lists, `/patients`, `/admin/accounts`, `/admin/usage`), `apps/api` (`patients`, `billing`), `packages/shared` (`patients`, `billing`)
- **Source:** US-017 (#189); prototype in Figma, approved by the owner on 2026-12-30 (sections of the patients, of the record, of the accounts and of the usage, and their phone versions; "Drawer e dialog" of the design system); code of `apps/api` and `apps/web` (checked on 2026-12-30)
- **Related ADRs:** ADR-022, ADR-023, ADR-027, ADR-028
- **Changes earlier specs:** listed in "What this replaces"

## Problem

Creating or correcting a patient takes the place of the list or of the record, so the psychologist loses sight of where she was. The page of a patient stacks the registration, the anamnesis, the notes and the finances, and does not say when the next session is nor what the last one was about, which is what she looks for between two sessions. On the phone a list is a pile of tall cards, and the words "Anterior" and "Próxima" take the line of its pages.

## Users

- **Psychologist with an account:** several times a day, on the computer and on the phone. Sees only the patients of her account, and only the record that is hers (ADR-022).
- **Platform admin:** gets the same lists and dialogs in the accounts and in the usage numbers, without any patient data (ADR-023).

## Contracts and integrations

No route is created. Two answers gain fields, with the access rules they already have:

| Method | Path | Change |
| ------ | ---- | ------ |
| GET, PUT, PATCH | `/api/patients/:id` and `/api/patients/:id/status`, wherever they answer the record | `firstAppointmentAt`, the start of the first session that is not cancelled and already started, or null; `nextAppointment`, `{ id, start }` of the first scheduled session that has not started, or null |
| GET | `/api/billing/summary` | `counts`, `{ received, due, upcoming }`: how many appointments each total of SPEC-008 adds up |

"Computer" is a screen from 1024 px wide and "phone" is any narrower one, as in SPEC-020.

**Three kinds of window**, used by every screen of the app from now on:

| Window | For | Here |
| ------ | --- | ---- |
| Drawer | Creating or changing a record with several fields | Novo paciente, Editar paciente |
| Dialog | One or two fields, a confirmation or a choice; red button when it cannot be undone or takes access away | Marcar como inativo, Desativar conta, sair sem salvar |
| Page | Clinical text | Anamnesis, progress notes and their histories |

**The page of the patient:** the name, the actions and the tabs are the same in every tab, and each tab has an address:

| Tab | Address |
| --- | ------- |
| Visão geral | `/patients/:id` |
| Anamnese | `/patients/:id/anamnesis` |
| Evoluções | `/patients/:id/notes` |
| Financeiro | `/patients/:id/finances` (new) |
| Cadastro | `/patients/:id/registration` (new) |

The anamnesis is chosen, filled in and corrected in a page of its own, without the tabs: `/patients/:id/anamnesis` with `section`, `model` or `edit` in the address, as today.

**What this replaces**

| Before | Now |
| ------ | --- |
| SPEC-004, AC-1 and AC-6: the form is a page | AC-1 to AC-9; what is stored, the rules and the messages stay |
| SPEC-004, AC-7 and AC-9: "Marcar como inativo" and "Reativar" beside the name | AC-25, in the tab "Cadastro" |
| SPEC-004, AC-18, and the foot of every list (#125): "Anterior", "Próxima", "1–10 de 57" | AC-10 to AC-12 |
| SPEC-008, AC-13 to AC-15: "Financeiro" is a section of the page, and says right below its title that nothing is owed (#85) | AC-24, a tab; what it adds up and lists stays, and that nothing is owed is said under "Pagamentos pendentes" |
| SPEC-009, AC-1 and AC-12, and SPEC-019, AC-1 and AC-11: the section "Anamnese" of the page | AC-19 and AC-20 |
| SPEC-009, AC-16: every link of the anamnesis asks before losing the answers typed | "Editar dados do paciente" no longer does: it opens over the page, which keeps them (AC-9) |
| SPEC-009, AC-3: every section as a button above the form | AC-21 and AC-22 |
| SPEC-011, AC-16: the section "Evoluções" of the page | AC-16, AC-17 and AC-23 |
| SPEC-014, AC-7: "Desativar" and "Cancelar" | AC-27 |
| SPEC-017, AC-1 and AC-12: the column "E-mail" and the cards of the phone | AC-13 and AC-26 |

## Acceptance criteria

Interface texts in pt-BR, as they must appear. In the examples it is Wednesday, 30/12/2026, in Brasília.

**Drawer**

- **AC-1** · Given the list of patients on the computer, when "Novo paciente" is chosen, then the address becomes `/patients/new` and a drawer opens over the right side of the screen, from the top to the bottom, with the list still seen behind it, darkened; it has the title "Novo paciente", the button "Fechar janela", the fields of SPEC-004 and, always in sight at the foot, "Salvar" and "Cancelar".
- **AC-2** · Given the phone, when a drawer opens, then it takes the whole screen, over the menu at the bottom, with the same title, fields and foot, and only the fields scroll.
- **AC-3** · Given a drawer that opens, then the focus goes to its first field, Tab and Shift+Tab stay inside it, and a screen reader reads it as a dialog named by its title and does not reach the page behind.
- **AC-4** · Given a drawer in which nothing was typed, when "Fechar janela", "Cancelar", Esc or the page behind it is chosen, then it closes at once and the focus goes back to what opened it or, when that is no longer there, to the title of the page.
- **AC-5** · Given a drawer with something typed, when it is closed in any of the ways of AC-4 or by an item of the menu, then the app asks "Sair sem salvar?", with "O que você digitou será perdido.", "Sair sem salvar" and "Continuar preenchendo", and the second keeps everything typed and gives the focus back to where it was; closing or reloading the tab makes the browser ask.
- **AC-6** · Given a drawer opened from another page of the app, when it closes without saving, then that page is as it was, with its filters and the page of its list; given its address opened directly, then `/patients/new` closes to `/patients`, and `/patients/<id>/edit` to the tab "Cadastro" of the patient.
- **AC-7** · Given a drawer being saved, then its buttons are disabled, the first one says "Salvando...", and none of the ways of AC-4 closes it.
- **AC-8** · Given a save that is refused or fails, then the drawer stays open with everything typed, the messages of SPEC-004 (AC-10 to AC-12 and AC-21) are inside it, what went wrong is beside the buttons, always in sight, and the focus goes to the first field with an error (to "Adicionar responsável" when a guardian is missing) or, without one, the message is announced.
- **AC-9** · Given the drawer of a new patient or of an edition, when it is saved, then it closes; a new patient opens in "Visão geral" with "Paciente cadastrado.", and an edition goes back to the page it was opened from, "Cadastro" or the anamnesis being filled in, whose answers typed stay, with "Dados do paciente atualizados.".

**Lists**

- **AC-10** · Given a list with 24 items on the computer, when its first page is shown, then its foot has "Itens por página" with "10", "1 a 10 de 24", the arrows named "Página anterior" (disabled) and "Próxima página", and the numbers 1, 2 and 3 between them, the current one with `aria-current="page"`.
- **AC-11** · Given the same list on the phone, then its foot has "1 a 10 de 24", the two arrows and "1 de 3" between them, without the numbers nor "Itens por página"; a size in the address still counts.
- **AC-12** · Given a list with up to 10 items, then it has no foot with pages; given its last page, then "Próxima página" is disabled.
- **AC-13** · Given the phone, when a list with several values per item is shown, then each item is a row between two lines, with what names it first and the other values under or beside it, instead of a card with labels; what only makes sense with its label keeps it, as "Pacientes: 24".
- **AC-14** · Given the list of patients, then each row has the name, the age and the phone, or "Responsável: Paula Lima · (11) 91234-5606" for an underage patient without a phone; on the phone it has the name and "10 anos. Responsável: Paula Lima", or only the age, with "Inativo" when it is the case.

**Page of the patient**

- **AC-15** · Given Marina Duarte, 46 years old, whose first session was in March 2026, when any tab opens, then the top has the link "Pacientes", which goes back to the list as it was left, her initials "MD" on the computer, the title "Marina Duarte", "46 anos. (11) 91234-5670. Em atendimento desde março de 2026.", "Agendar" and "Escrever evolução"; the phone is left out for who has none, and the last sentence for who had no session yet or is inactive, who has "Inativo" beside the name and no "Agendar", since only an active patient can be scheduled.
- **AC-16** · Given a patient with three or more notes, when "Visão geral" opens, then "Últimas evoluções" has the three most recent sessions, each with its date ("Hoje, 30 de dezembro", "28 de dezembro", or "28 de dezembro de 2025" in another year) and up to three lines of the text, cut with an ellipsis, and "Ver todas as evoluções", which opens the tab "Evoluções".
- **AC-17** · Given a patient without notes, then "Últimas evoluções" says "Nenhuma evolução ainda."; without an anamnesis, "Preencha a anamnese antes de escrever a evolução." with "Preencher anamnese", and "Escrever evolução" at the top opens the page that says the same (SPEC-011, AC-6).
- **AC-18** · Given a next session on 04/01/2027 at 09:00 and two sessions not paid that add up to 360 reais, when "Visão geral" opens, then it has "Próximo atendimento" with "Segunda, 4 de janeiro, 09:00" ("Hoje, 14:00" for one of today), which opens that session, or "Nenhum atendimento marcado."; and "Pendente de pagamento" with "R$ 360,00", "2 atendimentos" and "Registrar pagamento", which opens the tab "Financeiro", and is not shown when nothing is owed.
- **AC-19** · Given "Visão geral", then the card of the anamnesis has the title of its model, "Finalizada em 09/03/2026." and "Ver anamnese"; "Incompleta." and "Continuar anamnese"; or, not started, the title "Anamnese", "Não iniciada." and "Preencher anamnese"; and, for a patient with guardians, a card "Responsável" has the name, the relationship and the phone of the first one.
- **AC-20** · Given the tab "Anamnese", when it was finished, then it has the title of the model, "Finalizada em 09/03/2026. Preenchida por Helena Prado · CRP 06/123456", "Imprimir", "Corrigir respostas", the sections with their questions and answers and the history of SPEC-010; when it was not, it has "Não iniciada." or "Incompleta.", with the button of AC-19, which opens the choice of the model or the first section.
- **AC-21** · Given an anamnesis being filled in on the computer, then the page has the link with the name of the patient, the title of the model, "Camila Reis. Seção 2 de 12.", "Salvar e continuar depois" and, at the left of the questions, the list of the sections, the current one with `aria-current="step"` and each one with an answer saved with a check, read as "Identificação, com respostas"; choosing one saves and opens it, as in SPEC-009, AC-3.
- **AC-22** · Given the same page on the phone, then the list gives way to the field "Ir para a seção", with every section by its number and name, which saves and opens the one chosen.
- **AC-23** · Given the tab "Evoluções" of a patient with 38 notes from 09/03/2026 to today, then its top has "Evoluções" with "38" and "em 10 meses" (the months of the calendar from the first session to the last, both included), "Primeira sessão" with "09/03/2026" and "segunda-feira", and "Última sessão" with "30/12/2026" and "hoje"; below, the notes are as in SPEC-011 (AC-13 to AC-15) and SPEC-012, by month, with the whole text.
- **AC-24** · Given the tab "Financeiro", then it has "Recebido" with "36 atendimentos pagos", "Pendente" with "2 atendimentos" and "A realizar" with "1 atendimento", each with its amount, and "Pagamentos pendentes" with the date, the time, "Pendente" and the amount of each, the oldest first; the counts come from `counts`, which leaves out what has no fee, as the totals do.
- **AC-25** · Given the tab "Cadastro", then it has the data and every guardian of the patient, "Editar", which opens the drawer, and "Marcar como inativo", whose dialog has the text of SPEC-004 (AC-7), "Marcar como inativo" and "Voltar"; for an inactive patient, "Reativar" acts at once, without a dialog.

**Platform admin**

- **AC-26** · Given `/admin/accounts`, then each row has the account with the e-mail of its owner under the name, "Criada em", "Situação", "Pacientes", "Atend. no mês", "Último acesso" and the button; and on `/admin/usage` "Contas" has "criadas na plataforma" under the number and "Contas ativas" has "1 desativada", "2 desativadas" or "nenhuma desativada".
- **AC-27** · Given "Desativar" in an account, then the dialog has the text of SPEC-014 (AC-7), the red button "Desativar conta" and "Voltar"; in every dialog of the app the action comes first and the way back beside it.

**Failures, access and edges**

- **AC-28** · Given a part of "Visão geral" that does not load, then its place has "Algo deu errado. Tente novamente em instantes." with "Tentar novamente", and the other parts stay; while one loads it says "Carregando...", and none shows a zero or "nenhum" before it is known.
- **AC-29** · Given a patient of another account, or an `id` that does not exist, when any tab opens, then it says "Paciente não encontrado." with "Voltar para pacientes", without the top nor the tabs; given another member of the account, then the places of the anamnesis and of the notes have the messages of SPEC-009 (AC-19) and SPEC-011 (AC-20), without any text or date of them.
- **AC-30** · Given a session scheduled, rescheduled, cancelled or paid, or a note written, when she comes back to the page of the patient, then it shows the new situation without reloading.
- **AC-31** · Given the tab "Anamnese" printed, then the paper has what SPEC-010 (AC-14 to AC-16) says, without the top, the tabs or the buttons; and the title of the document never has the name of the patient, in any tab.
- **AC-32** · Given a screen of 360 px and a patient whose name has 200 characters without spaces, when any tab opens, then nothing but the row of tabs scrolls sideways, the open tab is in sight, and each tab is a link reached by Tab, the open one with `aria-current="page"`.

## Out of scope

- The drawers of the schedule: SPEC-023. "Agendar" (AC-15) opens `/schedule/new?patientId=<id>` with the patient already chosen, in the form that exists until then. The drawer of a ticket: SPEC-024.
- The tabs "Acompanhamento" and "Documentos": the part of the care cycle and of the documents, with the end of the care, which may later take the place of "Marcar como inativo".
- "Aceita receber lembretes por e-mail" in the form and "Lembretes por e-mail" in "Cadastro": the part of the reminders.
- The numbers in the menu of the admin, a photo of the patient, and sorting a list by a column.

## Risks and questions

- The owner ordered the development of the six parts of the approved prototype without stops (2026-12-30), so this spec is implemented while it is in review: its approval comes with the pull request that brings it (blocks no AC).
- Decided by the agent where the prototype is silent or differs from a rule that exists; none blocks AC-1:
  - **"Em atendimento desde" (AC-15)** is the month of the first session held, not of the registration. The care cycle may give it a better date later.
  - **"Ver histórico" (AC-23)** is only on a corrected note (SPEC-012, AC-4), though the prototype draws it on all of them; and the tab shows the whole text, since there is no page to open a single note.
  - **The hint of the phone (AC-1)** stays "Com DDD. Opcional para menores de 18 anos.": the one of the prototype, "Opcional com responsável.", would be wrong for an adult with a guardian.
  - **The e-mail of an account (AC-26)** is not in the prototype, but the admin searches by it and needs it to answer who writes.
  - **"Ir para a seção" (AC-22)** is not in the prototype of the phone; without it, going from section 12 to section 1 would take eleven saves.
  - **"Itens por página"** is not offered on the phone, as in the prototype (AC-11).
- The browser's back button closes a drawer and leaves a page without asking, losing what was typed, as in the other forms today (SPEC-009, risks): asking there needs a change of the router of the whole app (blocks no AC).
- The first lines of the last notes are now on the page that opens first (AC-16), as the owner approved in the prototype: clinical text is one step closer to who looks over her shoulder. It is on no list, notice nor page title, and is read only by her.
- AC-1, AC-2, AC-13 and AC-32 have an automated part (content, classes, focus) and a check by eye at 360, 768 and 1440 px, since jsdom has no layout.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `196-patients-without-leaving-the-page`. Tests: `apps/api/test/patient-sessions.e2e-spec.ts` and `apps/api/test/billing.e2e-spec.ts` (e2e), `packages/shared/src/progress-notes.test.ts` (shared) and, in `apps/web/src/`: `pages/patients/PatientDrawerOverPage.test.tsx` (drawer), `pages/patients/PatientLayout.test.tsx` (page), `pages/patients/PatientsPage.test.tsx` (patients), `pages/records/AnamnesisPage.test.tsx` (anamnesis), `pages/records/AnamnesisVersions.test.tsx` (versions), `pages/records/ProgressNotes.test.tsx` (notes), `pages/finances/PatientFinances.test.tsx` (finances), `components/Pagination.test.tsx` (pages), `components/ui/data-table.test.tsx` (table), `pages/admin/AccountsPage.test.tsx` and `pages/admin/UsagePage.test.tsx` (admin).

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | drawer · AC-1 | ✅ 👁 |
| AC-2 | drawer · AC-2 | ✅ 👁 |
| AC-3 | drawer · AC-3 | ✅ |
| AC-4 | drawer · AC-4 | ✅ |
| AC-5 | drawer · AC-5 | ✅ |
| AC-6 | drawer · AC-6 | ✅ |
| AC-7 | drawer · AC-7 | ✅ |
| AC-8 | drawer · AC-8 | ✅ |
| AC-9 | drawer · AC-9 | ✅ |
| AC-10 | pages · #125, AC-10 | ✅ |
| AC-11 | pages · AC-11 | ✅ |
| AC-12 | pages · AC-12 | ✅ |
| AC-13 | table · AC-13 | ✅ 👁 |
| AC-14 | patients · AC-4, AC-14 | ✅ |
| AC-15 | e2e · AC-15; page · AC-15 | ✅ 👁 |
| AC-16 | shared · AC-16; notes · AC-16 | ✅ 👁 |
| AC-17 | notes · AC-17 | ✅ |
| AC-18 | e2e · AC-18; page · AC-18 | ✅ |
| AC-19 | anamnesis · AC-19; page · AC-19 | ✅ |
| AC-20 | page · AC-20; anamnesis · SPEC-009 AC-10; versions · SPEC-010 | ✅ |
| AC-21 | anamnesis · AC-21 | ✅ |
| AC-22 | anamnesis · AC-22 | ✅ |
| AC-23 | shared · AC-23; notes · AC-23, SPEC-011 AC-13 to AC-15 | ✅ 👁 |
| AC-24 | e2e (billing) · AC-24; finances · AC-24 | ✅ |
| AC-25 | page · AC-25 | ✅ |
| AC-26 | admin · AC-26 | ✅ |
| AC-27 | admin · AC-27 | ✅ |
| AC-28 | page · AC-28 | ✅ |
| AC-29 | e2e · AC-29; page · AC-29 | ✅ |
| AC-30 | drawer · AC-30 | ✅ |
| AC-31 | page · AC-31; versions · SPEC-010 AC-14 to AC-16 | ✅ |
| AC-32 | page · AC-32 | ✅ 👁 |

- **Checked by eye** in Chrome, over the production build, at 360, 768 and 1440 px, with the demonstration data and with a name of 200 characters: only the row of tabs scrolls sideways, and the open tab is always in sight.
