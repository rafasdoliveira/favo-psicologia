# SPEC-019 · Choose the anamnesis model of each patient

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-24
- **Date:** 2026-12-24
- **User story:** US-010 (#132)
- **Issue:** #176
- **Type:** feat
- **Area:** `packages/shared` (the models), `apps/api` (`records`), `apps/web` (`/patients/:id/anamnesis` and the patient's page)
- **Source:** US-010 (#132), from the owner's review of 2026-12-18; the owner's decision of 2026-12-24 (models made by the platform, starting with an adult one); references of the adult model below
- **Related ADRs:** ADR-022, ADR-023

## Problem

Every patient gets the child and adolescent questions (SPEC-009), so an adult is asked about school, toys and the parents' bed. The psychologist skips most of the form and has nowhere to write what matters for an adult, such as work, relationships, health and previous treatment.

## Users

- **Psychologist with an account:** chooses the model once per patient, when starting the anamnesis, on a computer, a tablet or a phone.
- **Platform admin:** never reads an anamnesis nor its model (ADR-023).

## Contracts and integrations

The routes of SPEC-009 and SPEC-010 stay, with one more field, `model`:

| Method | Path | Change |
| ------ | ---- | ------ |
| GET | `/api/patients/:id/anamnesis` | Also answers `model`: `child_adolescent` or `adult`; null before the first save |
| PUT | `/api/patients/:id/anamnesis` | Also accepts `model`, stored by the first save; without it, `child_adolescent` |
| POST | `/api/patients/:id/anamnesis/corrections` | Also accepts `model`, with the same rule |
| GET | `/api/patients/:id/anamnesis/versions/:number` | Also answers `model` |

- The models live in `packages/shared`, as today: each has an id, a name, a title, its sections and its questions. The psychologist does not create or change them.
- The answers follow the rules by kind of SPEC-009, against the questions of the model.
- In the database, `anamneses` gets `model`; the rows that exist get `child_adolescent`. The versions of a correction have the model of their anamnesis.
- Web route: `/patients/:id/anamnesis?model=<id>&section=<n>`; `model` is only used before the first save.

| Model | Name in the choice | Title of the page and of the print | Description in the choice |
| ----- | ------------------ | ---------------------------------- | ------------------------- |
| `child_adolescent` (default) | Infantojuvenil | Anamnese infantojuvenil | Para crianças e adolescentes, respondida com a família. |
| `adult` | Adulto | Anamnese de adulto | Para adultos: demanda, saúde, história de vida, relações e trabalho. |

### Questions of the adult model

A first version, **to be validated by a psychologist before production** (see "Risks and questions"). The name, the date of birth and the CPF come from the patient's record, as in SPEC-009, AC-2. \* is required to finish. "Help" is the text under the question.

| Section | `id` | Question | Kind | Help |
| ------- | ---- | -------- | ---- | ---- |
| 1. Identificação | `interviewDate` \* | Data da entrevista | date | |
| | `emergencyContact` | Quem avisar em caso de emergência? | short | Nome e relação com a pessoa |
| | `emergencyPhone` | Em caso de emergência, qual número ligar? | phone | |
| | `maritalStatus` | Estado civil | short | |
| | `education` | Escolaridade | short | |
| | `occupation` | Profissão ou ocupação | short | |
| | `household` | Com quem mora? | long | |
| 2. Demanda | `mainComplaint` \* | O que motivou a busca por atendimento? | long | Nas palavras da pessoa, sempre que possível |
| | `referral` | Como chegou ao atendimento? | long | Iniciativa própria ou de outra pessoa / quem encaminhou e com que objetivo |
| | `expectations` | O que espera do acompanhamento? | long | |
| 3. História da queixa | `complaintOnset` | Quando e como começou? | long | O que acontecia na época / possíveis fatores que desencadearam |
| | `complaintEvolution` | Como evoluiu até hoje? | long | Frequência / intensidade / períodos de melhora e de piora |
| | `complaintImpact` | Como afeta a vida da pessoa? | long | Trabalho / estudos / relações / autocuidado |
| | `complaintAttempts` | O que já tentou para lidar com isso? | long | |
| 4. Saúde | `healthConditions` | Tem ou teve problemas de saúde importantes? | long | Doenças / cirurgias / internações |
| | `medications` | Usa algum medicamento? | long | Qual / dose / quem prescreveu / há quanto tempo |
| | `previousTreatment` | Já fez acompanhamento psicológico ou psiquiátrico? | long | Quando / por quanto tempo / motivo / como foi |
| | `currentTreatment` | Está em acompanhamento com outro profissional de saúde? | yesNo | |
| | `currentTreatmentDetails` | Se sim, com quem e para quê? | long | |
| 5. Hábitos e rotina | `sleep` | Como é o sono? | long | Horários / qualidade / mudanças recentes |
| | `eating` | Como é a alimentação? | long | Apetite / mudanças recentes de peso |
| | `physicalActivity` | Pratica atividade física? | long | |
| | `substances` | Faz uso de álcool, tabaco ou outras substâncias? | long | Quais / frequência / quantidade / se já trouxe prejuízos |
| | `routineAndLeisure` | Como é um dia comum e o que faz para descansar ou se divertir? | long | |
| 6. História de vida | `childhood` | Como foi a infância? | long | Desenvolvimento / escola / amizades / ambiente em casa |
| | `adolescence` | Como foi a adolescência? | long | |
| | `adultLife` | Quais foram os acontecimentos mais marcantes da vida adulta? | long | Mudanças / perdas / conquistas |
| | `difficultExperiences` | Viveu alguma situação de violência, abuso ou trauma que queira relatar? | long | Registre só o necessário para o acompanhamento |
| 7. Família de origem | `familyOfOrigin` | Quem faz parte da família de origem? | long | Pais / irmãos / outras pessoas que cuidaram dela |
| | `familyRelationships` | Como são ou foram essas relações? | long | |
| | `familyMentalHealth` | Há histórico de transtornos mentais, dependência de substâncias ou suicídio na família? | long | |
| 8. Relações e rede de apoio | `partner` | Tem ou teve relacionamentos afetivos importantes? | long | Situação atual / como é a relação |
| | `children` | Tem filhos? | long | Idades / como é a relação |
| | `supportNetwork` | Com quem pode contar? | long | Amigos / família / comunidade |
| | `sexuality` | Há algo sobre sexualidade que queira trazer? | long | Só se for importante para a demanda |
| | `spirituality` | Religião ou espiritualidade tem um papel importante na vida da pessoa? | long | Só se ela quiser relatar |
| 9. Trabalho e condições de vida | `work` | Como é a relação com o trabalho ou os estudos? | long | Trajetória / satisfação / dificuldades / relações |
| | `livingConditions` | Como estão a moradia e a situação financeira? | long | Se há preocupações nessas áreas |
| 10. Aspectos emocionais | `mood` | Como tem se sentido na maior parte do tempo? | long | Humor / ansiedade / irritação / medos / preocupações |
| | `selfDescription` | Como a pessoa se descreve? | long | Jeito de ser / como lida com pressão, críticas e frustrações |
| | `strengths` | Quais são seus pontos fortes e interesses? | long | |
| 11. Segurança | `suicidalThoughts` | Já pensou em se machucar ou em tirar a própria vida? | yesNo | |
| | `suicidalThoughtsDetails` | Se sim, quando, com que frequência, e houve plano ou tentativa? | long | |
| | `currentViolence` | Está vivendo alguma situação de violência ou ameaça? | yesNo | |
| | `currentViolenceDetails` | Se sim, qual? | long | |
| | `safetyMeasures` | Que cuidados foram combinados? | long | Pessoas de apoio / serviços acionados / encaminhamentos |
| 12. Fechamento | `initialGoals` | Objetivos iniciais do trabalho | long | O que foi combinado com a pessoa |
| | `otherNotes` | Algo importante que não abordamos? | long | |

**References of the model** (read on 2026-12-24). No model of anamnesis published by the CFP or a CRP was found; what they set is what a record must have.

- [Resolução CFP 1/2009](https://www.normasbrasil.com.br/norma/resolucao-1-2009_111535.html), art. 2: identification, "avaliação de demanda e definição de objetivos do trabalho", evolution and referral. It is why the model has "Demanda" and "Objetivos iniciais do trabalho". Art. 5 gives the person access to everything in it, and art. 6 asks to record only what is needed when the record is shared with other professionals.
- [CRP SP Orienta, "Prontuários e Registro Documental dos Serviços de Psicologia"](https://www.crpsp.org/uploads/impresso/352768/mhZhz_GAn7HfQOARLu3d6SGnhRGBdGSr.pdf), January 2024: the record is mandatory in psychotherapy, open to the person, and kept for at least five years.
- Zuardi and Loureiro, ["Semiologia psiquiátrica"](https://journals.usp.br/rmrp/article/download/711/723/1387), Medicina (Ribeirão Preto), 1996: the topics of the clinical history of an adult (complaint and who referred, onset and course, health, medication and substances, childhood, adolescence, adult life, work, relationships, living conditions and family). The physical and mental state examinations of that guide are of psychiatry and were left out, and so were ethnic group and prenatal history. The self-harm, violence and support questions were organized by the agent.

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**Choosing**

- **AC-1** · Given a patient without an anamnesis, when "Preencher anamnese" is chosen, then `/patients/<id>/anamnesis` has the title "Anamnese" and shows "Escolha o modelo da anamnese" with the two models of the table, each with its description, and the button "Começar". "Adulto" is already selected for a patient of 18 or older on that day in Brasília, and "Infantojuvenil" for a younger one; either can be chosen for any patient.
- **AC-2** · Given that choice, when "Adulto" is selected and "Começar" is chosen, then section 1 of the adult model opens, with the title "Anamnese de adulto" and `model=adult` in the address, so a reload shows the same; nothing is stored yet.
- **AC-3** · Given a model chosen and nothing saved yet, when "Trocar modelo" is chosen, then the choice opens again; with answers typed, it first asks as in SPEC-009, AC-16. After the first save, "Trocar modelo" is not shown.
- **AC-4** · Given an anamnesis not started and an address whose `model` does not exist, when it opens, then the choice of AC-1 is shown.

**Filling in and reading**

- **AC-5** · Given the adult model, when the anamnesis is filled in, then it shows the 12 sections and the questions of the table, in that order, and saving, finishing, correcting and the history work as in SPEC-009 and SPEC-010.
- **AC-6** · Given the first save, when it is accepted, then the API stores the model sent or, without `model`, `child_adolescent`.
- **AC-7** · Given an anamnesis already started, when a save or a correction is sent with the current `revision` and another `model`, then the API answers 409 "O modelo não pode ser trocado depois de iniciada a anamnese." and changes nothing.
- **AC-8** · Given an answer to a question that is not of the model sent, when it is saved, then the API answers 400 with "Pergunta desconhecida." for it, as in SPEC-009, AC-13.
- **AC-9** · Given the adult model without "Data da entrevista" or "O que motivou a busca por atendimento?", when it is finished, then it is refused as in SPEC-009, AC-9, and with only those two answered it is accepted.
- **AC-10** · Given an anamnesis started, when its page or a version of it is opened or printed, then the title is the one of its model ("Anamnese infantojuvenil" or "Anamnese de adulto") and the questions are the ones of its model, whatever the `model` of the address.
- **AC-11** · Given the patient's page, when the anamnesis was started, then the section "Anamnese" shows the name of the model beside the status, as "Finalizada · Adulto" or "Incompleta · Infantojuvenil".

**What already exists**

- **AC-12** · Given the anamneses and versions stored before this spec, when the migration runs, then all have the model `child_adolescent`, and their answers, dates and versions do not change.

**Errors, access and edges**

- **AC-13** · Given two tabs that choose different models for the same patient, when the second one saves, then it gets the 409 of SPEC-009, AC-14, and what was typed is kept.
- **AC-14** · Given a `model` that does not exist, when it is sent to the API, then it answers 400 with `fields.model` "Escolha um modelo da lista." and stores nothing.
- **AC-15** · Given a section number over the ones of the model (`section=13` in the adult, `section=11` in the child and adolescent one), when the page opens, then it shows section 1.
- **AC-16** · Given another member of the account, another account or no access token, when any of the routes is called, then the answer is the one of SPEC-009, AC-18 to AC-20, and a platform admin gets the 403 of SPEC-014; none of them has the model.
- **AC-17** · Given a screen of 360 px, when the choice and the sections of the adult model open, then nothing goes past the side of the screen.

## Out of scope

- Models created or changed by the psychologist, and other models (couple, neuropsychological): each comes with its own story.
- Changing the model of an anamnesis already saved, and a second anamnesis for the same patient, such as for who turned 18.
- Showing or hiding a question by the answer to another one.
- Warnings or alerts from the answers of "Segurança": the system records, and the psychologist evaluates.
- The mental state examination and psychological tests.

## Risks and questions

- Decided by the owner on 2026-12-24: the models are made by the platform in this version, and the adult one is written now and validated by a psychologist later.
- **The adult model is not validated yet.** Its questions can change freely while there is no real patient. Validating it is a condition to go to production, as the texts of the terms (#100); it is tracked in #177.
- **After production, the questions of a model do not change:** a different wording would change what an old record appears to have asked. A revised model becomes a new one, and the previous one stays only to be read.
- Decided by the owner on 2026-12-24: "Adulto" comes already selected for a patient of 18 or older (AC-1), to avoid the most likely mistake. The story asked for the default model selected for everyone; the default stays for a save sent without a model (AC-6).
- **The wrong model saved by mistake** cannot be changed (out of scope of the story). Until the first save, changing is free (AC-3); after it, the correction is only in the database.
- The adult model asks about sexuality, religion, violence and suicide, all optional: they are sensitive data (LGPD, art. 11), under the same secrecy as the rest of the record. The data map is updated with the implementation.

## Implementation

Branch `176-choose-the-anamnesis-model`. Tests: `apps/api/test/anamnesis-models.e2e-spec.ts` (e2e), `packages/shared/src/anamnesis.test.ts` (schema) and `apps/web/src/pages/records/AnamnesisModels.test.tsx` (web).

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | schema · AC-1; web · AC-1 | ✅ |
| AC-2 | web · AC-2 | ✅ 👁 |
| AC-3 | web · AC-3 | ✅ 👁 |
| AC-4 | web · AC-4 | ✅ |
| AC-5 | e2e · AC-5; schema · AC-5; web · AC-5 | ✅ 👁 |
| AC-6 | e2e · AC-6; schema · AC-6 | ✅ |
| AC-7 | e2e · AC-7 | ✅ |
| AC-8 | e2e · AC-8; schema · AC-8 | ✅ |
| AC-9 | schema · AC-9; web · AC-9 | ✅ |
| AC-10 | e2e · AC-10; web · AC-10 | ✅ |
| AC-11 | web · AC-11 | ✅ |
| AC-12 | e2e · AC-12 | ✅ |
| AC-13 | e2e · AC-13; web · AC-13 | ✅ |
| AC-14 | e2e · AC-14; schema · AC-14 | ✅ |
| AC-15 | web · AC-15 | ✅ |
| AC-16 | e2e · AC-16 | ✅ |
| AC-17 | none automated (jsdom has no layout) | 👁 |

- **AC-17, AC-2, AC-3 and AC-5, checked by eye** in WebKit at 360 and 1024 px: the choice and the 12 sections of the adult model, with nothing past the side; the arrows of the keyboard change the choice, and starting or changing the model takes the focus to the title.
- **AC-12:** the 14 anamneses and the version of the local database were compared before and after the migration, and did not change.
- The choice also says "O modelo não pode ser trocado depois que as respostas são salvas, o que também acontece ao mudar de seção.", since the first save cannot be undone.
- Going back to the choice reads the anamnesis again: after the 409 of AC-13, the one started in the other tab opens, instead of a choice that would be refused again.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`
