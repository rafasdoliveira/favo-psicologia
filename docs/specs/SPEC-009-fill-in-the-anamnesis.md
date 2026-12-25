# SPEC-009 · Fill in the anamnesis of a patient

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-16
- **Date:** 2026-12-16
- **User story:** US-005 (#15)
- **Issue:** #54
- **Type:** feat
- **Area:** `apps/api` (new `records` module), `packages/shared` (the questions, schemas and messages), `apps/web` (new `/patients/:id/anamnesis` page and the patient page)
- **Source:** US-005 (#15); child and adolescent model of the prototype `psycho` (its file in `apps/web` was removed by SPEC-014)
- **Related ADRs:** ADR-022, ADR-023

## Problem

At intake the psychologist interviews the family about the child's history, in a conversation that rarely fits one sitting. In the prototype `psycho` the anamnesis was one long form, saved only when complete, linked to the patient by the name typed in it, and every answer was visible to the admin. She needs the history in the record of the right patient, filled in at her pace, and seen by nobody else.

## Users

- **Psychologist with an account:** fills in one anamnesis per new patient, during or after the interview, on a computer, a tablet or a phone. Only who filled it in reads it.
- **Platform admin:** never reads it, through any route (ADR-023). The role does not exist yet (US-008), so the rule is proven through another account and through another member of the same account.

## Contracts and integrations

Both routes are created by this spec in `apps/api`. They require the access token (SPEC-002); the account and the psychologist are always the ones of the token.

| Method | Path | Use |
| ------ | ---- | --- |
| GET | `/api/patients/:id/anamnesis` | `{ status, revision, answers, startedAt, updatedAt, finishedAt }`; before the first save, `status: "not_started"`, `revision: 0`, no answers and null dates |
| PUT | `/api/patients/:id/anamnesis` | `{ revision, answers, finish }`: saves all the answers, replacing the ones stored; `finish: true` also finishes it. Answers what the GET would |

- `status` is `not_started` ("Não iniciada"), `incomplete` ("Incompleta") or `finished` ("Finalizada").
- `revision` goes up by one at each save. The PUT sends the one it read, so a save never erases another made meanwhile in another tab or device.
- `answers` is an object from the id of the question to its text; the ids, in English, are defined in `packages/shared`. An empty answer is the same as none and is not stored.
- A patient has at most one anamnesis.

Web routes, behind the sign-in: `/patients/:id/anamnesis`, with `?section=<n>` from 1 to 10; and an "Anamnese" section in the patient's page (SPEC-004). The prototype's "Anamnese" tab leaves the menu, with its screen.

**Answers**

| Kind | Rule | Message when it fails |
| ---- | ---- | --------------------- |
| short | Up to 200 characters | "Use até 200 caracteres." |
| long | Up to 5,000 characters, with line breaks | "Use até 5.000 caracteres." |
| yes/no | "Sim" or "Não", or not answered; a choice can be cleared | "Escolha Sim ou Não." |
| date | A real date, not after today in Brasília time | "Informe uma data válida." |
| phone | The rule of the patient's phone (SPEC-004) | "Informe um telefone com DDD." |

**Questions of the child and adolescent model**

The texts are the prototype's. Full name, guardians, age, date of birth and CPF, which it asked again, come from the patient's record and are only shown at the top of section 1.

**1. Identificação**

| Question *(help text)* | Answer |
| --- | --- |
| Data da entrevista | date, **required** |
| Em caso de emergência, qual número ligar? | phone |
| Qual o nome da escola que estuda? | short |
| Qual série (escolar) cursa atualmente? | short |

**2. Queixa Principal**

| Question *(help text)* | Answer |
| --- | --- |
| Qual é a queixa que motivou o acompanhamento? *(Tempo de duração da queixa / Possíveis causas relacionadas à queixa / Históricos ou episódios prévios associados)* | long, **required** |
| Soluções esperadas no tratamento *(Expectativas da família e quais pontos são prioridade para "resolver" nesse momento)* | long |

**3. Aspectos Familiares**

| Question *(help text)* | Answer |
| --- | --- |
| A criança foi planejada ou desejada? | yes/no |
| A gestação foi bem aceita? | yes/no |
| Como foi a gestação? Parto normal ou cesárea? *(Inclua as experiências psicológicas da mãe durante a gestação)* | long |

**4. Sono**

| Question *(help text)* | Answer |
| --- | --- |
| A criança tem uma boa qualidade de sono? | yes/no |
| Ela se movimenta muito enquanto dorme? | yes/no |
| A criança costuma ter pesadelos? | yes/no |
| Ela fala enquanto está dormindo? | yes/no |
| Ela range os dentes durante o sono? | yes/no |
| A criança é sonâmbula? | yes/no |
| A criança apresenta insônia? | yes/no |
| A criança dorme sozinha? | yes/no |
| Ela costuma sair da cama e ir para a cama dos pais? | yes/no |
| Qual o horário em que a criança costuma dormir? | short |
| Qual o horário em que ela costuma acordar? | short |
| Outras observações sobre o sono | long |

**5. Alimentação**

| Question *(help text)* | Answer |
| --- | --- |
| Ela rejeitou algum tipo de alimento? | yes/no |
| Como é a alimentação da criança? | long |
| Ela recebe ajuda para se alimentar? | yes/no |
| A família costuma se reunir para as refeições? | yes/no |
| Como são os almoços e jantares? | long |

**6. Interações e Relações Sociais**

| Question *(help text)* | Answer |
| --- | --- |
| A criança tem amigos? | yes/no |
| Ela prefere brincar sozinha? | yes/no |
| Quem são as companhias da criança? | long |
| Como ela se relaciona com outras crianças? | long |
| A criança já foi vítima ou testemunhou bullying? *(Na escola ou em outros ambientes)* | long |
| Ela tem dificuldade para se adaptar ou iniciar amizades? *(Se sim, como lida com isso?)* | long |
| Como a criança reage em situações de grupo ou atividades sociais com outras crianças? | long |
| Ela demonstra empatia pelos outros, consegue perceber quando alguém está triste ou com dificuldades? | long |
| Como a criança lida com críticas ou repreensões? *(Na escola ou em casa)* | long |
| Ela lidera durante as brincadeiras? | yes/no |
| Tem dificuldade para perder ou ser contrariada? | long |
| Ela perde o interesse pelos brinquedos rapidamente? | yes/no |
| É excessivamente cuidadosa com seus brinquedos? | yes/no |
| Ela brinca com crianças da mesma idade, mais velhas ou mais novas? | long |
| Ela se adapta bem em novos ambientes? | long |

**7. Aspectos Emocionais**

| Question *(help text)* | Answer |
| --- | --- |
| Humor e aspectos emocionais *(Humor da criança no dia a dia / medos específicos / ansiedade / estresse e frustração / preocupações / insegurança / mudanças e novidades / dificuldades de falar sobre emoções)* | long |
| Comportamento e autorregulação *(Comportamento agressivo / Impulsivo / seguir regras / concentração / comportamentos disruptivos)* | long |

**8. Rotina Familiar**

| Question *(help text)* | Answer |
| --- | --- |
| A criança realiza alguma tarefa doméstica? | yes/no |
| Quais tarefas? | long |
| Ela recebe punição física quando faz algo errado ou se comporta de forma inadequada? | yes/no |
| Detalhe a pergunta anterior, se necessário: | long |
| Quando a criança faz algo certo, ela é recompensada por se comportar bem? | yes/no |
| Detalhe a pergunta anterior, se necessário: | long |
| Dinâmica familiar e cuidadores *(Quem cuida da criança a maior parte do tempo / relação com a mãe / relação com o pai / relação do casal / relação da criança com outros parentes / relacionamento com os irmãos (se tiver))* | long |

**9. Escolar**

| Question *(help text)* | Answer |
| --- | --- |
| A criança apresenta dificuldades na escola? | yes/no |
| Se sim, em que aspecto ou matéria? | long |
| Ela gosta de ir à escola? | yes/no |
| Ela reclama de algo relacionado à escola? | yes/no |
| Se sim, o que? | long |
| Há um horário determinado para as tarefas escolares? | yes/no |
| Os pais estudam com a criança? | yes/no |
| Como é a cobrança com as notas? | long |
| Mais alguma observação escolar? | long |

**10. Antecedentes Familiares**

| Question *(help text)* | Answer |
| --- | --- |
| Alguém da família tem transtornos psicológicos? Qual? | long |
| Há algum histórico de trauma ou algo que a criança tenha relatado? *(Ela foi exposta a algum evento traumático?)* | long |
| Algo importante que não abordamos? | long |

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**Filling in**

- **AC-1** · Given a patient without an anamnesis, when the psychologist chooses "Preencher anamnese" in the patient's page, then `/patients/<id>/anamnesis` opens with the patient's name shown and section 1, "Identificação", with the questions of the table in that order.
- **AC-2** · Given section 1, when it is shown, then it has, only to read, the full name, the date of birth with the age, the CPF and the guardians of the patient's record, with the link "Editar dados do paciente" to `/patients/<id>/edit`. For a patient of 18 or older without a guardian, "Responsáveis" is not shown, here, in the finished anamnesis or on paper.
- **AC-3** · Given any section, when she chooses "Próxima" or "Anterior" or another section in the list of sections, then the answers are saved, that section opens and the URL has its number, so a reload shows the same section with the answers saved.
- **AC-4** · Given answers typed, when she chooses "Salvar e continuar depois", then they are saved, the patient's page opens with "Anamnese salva.", and its "Anamnese" section shows "Incompleta" with "Continuar anamnese".
- **AC-5** · Given an anamnesis saved, when it is opened again, even from another device, then every answer is as it was saved, line breaks included, and a question without an answer is empty (for yes/no, neither is chosen).
- **AC-6** · Given a yes/no question answered, when she chooses "Limpar resposta" and saves, then it is stored without an answer.
- **AC-7** · Given a patient of any age, active or inactive, when the anamnesis is filled in, then it is accepted.

**Finishing and reading**

- **AC-8** · Given the date of the interview and the main complaint answered, when she chooses "Finalizar anamnese" in the last section, then the API stores it with `status: "finished"` and the time in `finishedAt`, and the page shows all the sections to read with "Anamnese finalizada.".
- **AC-9** · Given a required answer missing, when she chooses "Finalizar anamnese", then the API answers 400 and changes nothing, and the screen opens the section of the first one missing, shows "Responda para finalizar." under each one missing and, at the top, "Faltam respostas obrigatórias: " followed by the questions, each leading to its section; what was typed is kept.
- **AC-10** · Given a finished anamnesis, when it is opened, then it shows each section with its questions and answers to read, "Sem resposta" for the ones not answered, and "Finalizada em <DD/MM/AAAA>" in Brasília time.
- **AC-11** · Given a finished anamnesis, when a PUT is sent, then the API answers 409 "Esta anamnese já foi finalizada." and changes nothing.
- **AC-12** · Given the patient's page, when it is shown, then its "Anamnese" section has the status ("Não iniciada", "Incompleta" or "Finalizada") and one action: "Preencher anamnese", "Continuar anamnese" or "Ver anamnese".

**Errors and edges**

- **AC-13** · Given an answer against the rules of its kind, or an id that is not a question of the model, when it is sent, then the API answers 400 with `{ message: "Confira os campos destacados.", fields }` and stores nothing; on the screen the message is under the question, which stays open with what was typed. For the unknown id the message is "Pergunta desconhecida.".
- **AC-14** · Given the anamnesis saved in another tab after being opened here, or created there meanwhile, when this one is saved, then the API answers 409 and stores nothing, and the screen shows "Esta anamnese foi alterada em outra aba ou aparelho. Copie o que digitou e recarregue a página." and keeps what was typed.
- **AC-15** · Given a network failure or a 5xx answer when saving, then the section stays open with what was typed and "Algo deu errado. Tente novamente em instantes.".
- **AC-16** · Given answers typed and not saved, when she leaves by a link or the menu of the app, then it asks "Sair sem salvar? As respostas digitadas nesta seção serão perdidas.", with "Sair sem salvar" and "Continuar preenchendo"; when she closes or reloads the tab, the browser asks for confirmation.
- **AC-17** · Given a `section` that is not a number from 1 to 10, when the page opens, then it shows section 1.

**Access and secrecy**

- **AC-18** · Given a patient of another account, or an `id` that does not exist or is not valid, when either route is called, then the API answers 404 "Paciente não encontrado.", and the page shows it with "Voltar para pacientes".
- **AC-19** · Given another user who is a member of the same account, when they call either route for a patient whose anamnesis the psychologist started, then the API answers 403 "Somente quem preencheu a anamnese pode vê-la." without any answer, status or date of it.
- **AC-20** · Given no valid access token, when either route is called, then the API answers 401 "Entre para continuar.", and the page opens `/sign-in?next=/patients/<id>/anamnesis`.
- **AC-21** · Given any request or error of these routes, then no log line or error answer carries an answer or the patient's name, the answers of the API have `Cache-Control: no-store`, and the web app stores no answer in `localStorage`, `sessionStorage` or `IndexedDB`.
- **AC-22** · Given a patient with an anamnesis, when DELETE is called on its route, then the API answers 404 and the anamnesis is still there: no route deletes it.

## Out of scope

- Printing or saving as PDF, correcting a finished anamnesis and its history: SPEC-010, of the same story.
- Other models (adult, couple), questions created by the psychologist and attachments.
- The family filling in by a link, and scheduling from this screen.
- The requirement of an anamnesis before a progress note: US-006.
- The admin's "Anamneses" tab of the prototype, which calls a route that does not exist: US-008.

## Risks and questions

Proposed by the agent and kept by the owner at the approval (2026-12-16); none blocks AC-1:

- **Required answers (AC-8, AC-9):** only "Data da entrevista" and the main complaint. The prototype required the name, the guardians and the date; the first two now come from the record.
- **Any age (AC-7):** the model speaks of "a criança", but US-006 only accepts progress notes with an anamnesis, so refusing adults would leave them without notes until there is an adult model.
- **Only who filled it in (AC-19):** today each account has one person. If a clinic gains more than one psychologist, sharing or handing over a record will need its own story.
- **Two more sections than the story says:** "Escolar" and "Antecedentes Familiares" are in the prototype's model and are kept.
- **Back button of the browser (AC-16):** inside the app it leaves without asking, and loses what was typed since the last save, at most one section. Asking there too needs a change of the router of the whole app, left for its own issue if it proves necessary.
- Decided by the owner on 2026-12-24 (#179): the anamnesis of an adult without a guardian does not show "Responsáveis"; until then it said "Nenhum responsável cadastrado.", as if something were missing (AC-2).
- The answers are stored as text in the database, protected by the access rules; encrypting the database and its backups is for the deploy ADR, and the retention period for the retention policy, both before production.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `54-fill-in-the-anamnesis` (#54). API in `apps/api/test/anamneses.e2e-spec.ts` (e2e), rules in `packages/shared/src/anamnesis.test.ts` (shared), screens in `apps/web/src/pages/records/AnamnesisPage.test.tsx` (web).

| Criterion | Test | Status |
| --------- | ---- | ------ |
| AC-1 | shared · AC-1 (2); web · AC-1 (11) | ✅ |
| AC-2 | web · AC-2; `PatientIdentification.test.tsx` · AC-2 (4) | ✅ |
| AC-3 | web · AC-3 (4) | ✅ |
| AC-4 | e2e · AC-4; web · AC-4 | ✅ |
| AC-5 | e2e · AC-5 (2); shared · AC-5 (2); web · AC-5 (2) | ✅ |
| AC-6 | e2e · AC-6; shared · AC-6 (4); web · AC-6 (2) | ✅ |
| AC-7 | e2e · AC-7 (2) | ✅ |
| AC-8 | e2e · AC-8; web · AC-8 | ✅ |
| AC-9 | e2e · AC-9; shared · AC-9; web · AC-9 (3) | ✅ |
| AC-10 | web · AC-10 | ✅ |
| AC-11 | e2e · AC-11 | ✅ |
| AC-12 | web · AC-12 (3) | ✅ |
| AC-13 | e2e · AC-13 (2); shared · AC-13 (13); web · AC-13 (3) | ✅ |
| AC-14 | e2e · AC-14 (4); shared · AC-14 (4); web · AC-14 | ✅ |
| AC-15 | web · AC-15 (2) | ✅ |
| AC-16 | web · AC-16 (7); `Dashboard.test.tsx` · SPEC-009 AC-16 (2) | ✅ |
| AC-17 | web · AC-17 (4) | ✅ |
| AC-18 | e2e · AC-18 (6); web · AC-18 | ✅ |
| AC-19 | e2e · AC-19 (2); web · AC-19 | ✅ |
| AC-20 | e2e · AC-20 (2); `App.test.tsx` · SPEC-009 AC-20 | ✅ |
| AC-21 | e2e · AC-21 (5); web · AC-21 | ✅ |
| AC-22 | e2e · AC-22 | ✅ |

Notes:

- The messages by question come in `fields` as `answers.<id>`; the questions and their ids are in `packages/shared/src/anamnesis-model.ts`.
- The API now accepts JSON bodies of up to 1 MB: with the default of 100 kB, an anamnesis with long answers was refused.
- The screen always reads the anamnesis again when it opens and does not keep it in memory after it closes.
- Signing out from the menu also asks before losing what was typed.
- A session ended elsewhere (a sign-out in another tab) sends the next save to the sign-in, and the section being typed is lost: it is how SPEC-002 works for every screen, to be improved in #56.
