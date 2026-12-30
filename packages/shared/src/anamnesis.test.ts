import { describe, expect, it } from 'vitest'
import { ANAMNESIS_MESSAGES, anamnesisCorrectionSchema, anamnesisSaveSchema, sameAnswers } from './anamnesis.js'
import { ANAMNESIS_MODELS, type AnamnesisModelId, suggestedAnamnesisModel } from './anamnesis-model.js'
import { addDays } from './appointments.js'
import { validate } from './auth.js'
import { todayInSaoPaulo } from './patients.js'

/** The table of the spec: id, kind, label and help of each question. */
const QUESTIONS = [
  'interviewDate | date required | Data da entrevista',
  'emergencyPhone | phone | Em caso de emergência, qual número ligar?',
  'school | short | Qual o nome da escola que estuda?',
  'schoolGrade | short | Qual série (escolar) cursa atualmente?',
  'mainComplaint | long required | Qual é a queixa que motivou o acompanhamento? | Tempo de duração da queixa / Possíveis causas relacionadas à queixa / Históricos ou episódios prévios associados',
  'expectedSolutions | long | Soluções esperadas no tratamento | Expectativas da família e quais pontos são prioridade para "resolver" nesse momento',
  'plannedChild | yesNo | A criança foi planejada ou desejada?',
  'pregnancyAccepted | yesNo | A gestação foi bem aceita?',
  'pregnancyAndBirth | long | Como foi a gestação? Parto normal ou cesárea? | Inclua as experiências psicológicas da mãe durante a gestação',
  'sleepGoodQuality | yesNo | A criança tem uma boa qualidade de sono?',
  'sleepMovesALot | yesNo | Ela se movimenta muito enquanto dorme?',
  'sleepNightmares | yesNo | A criança costuma ter pesadelos?',
  'sleepTalks | yesNo | Ela fala enquanto está dormindo?',
  'sleepGrindsTeeth | yesNo | Ela range os dentes durante o sono?',
  'sleepWalks | yesNo | A criança é sonâmbula?',
  'sleepInsomnia | yesNo | A criança apresenta insônia?',
  'sleepAlone | yesNo | A criança dorme sozinha?',
  'sleepGoesToParentsBed | yesNo | Ela costuma sair da cama e ir para a cama dos pais?',
  'sleepBedtime | short | Qual o horário em que a criança costuma dormir?',
  'sleepWakeUpTime | short | Qual o horário em que ela costuma acordar?',
  'sleepNotes | long | Outras observações sobre o sono',
  'eatingRejectedFood | yesNo | Ela rejeitou algum tipo de alimento?',
  'eatingHabits | long | Como é a alimentação da criança?',
  'eatingReceivesHelp | yesNo | Ela recebe ajuda para se alimentar?',
  'eatingFamilyMeals | yesNo | A família costuma se reunir para as refeições?',
  'eatingLunchAndDinner | long | Como são os almoços e jantares?',
  'socialHasFriends | yesNo | A criança tem amigos?',
  'socialPrefersPlayingAlone | yesNo | Ela prefere brincar sozinha?',
  'socialCompanions | long | Quem são as companhias da criança?',
  'socialRelationsWithChildren | long | Como ela se relaciona com outras crianças?',
  'socialBullying | long | A criança já foi vítima ou testemunhou bullying? | Na escola ou em outros ambientes',
  'socialDifficultyMakingFriends | long | Ela tem dificuldade para se adaptar ou iniciar amizades? | Se sim, como lida com isso?',
  'socialGroupReaction | long | Como a criança reage em situações de grupo ou atividades sociais com outras crianças?',
  'socialEmpathy | long | Ela demonstra empatia pelos outros, consegue perceber quando alguém está triste ou com dificuldades?',
  'socialCriticism | long | Como a criança lida com críticas ou repreensões? | Na escola ou em casa',
  'socialLeadsPlay | yesNo | Ela lidera durante as brincadeiras?',
  'socialDifficultyLosing | long | Tem dificuldade para perder ou ser contrariada?',
  'socialLosesInterestInToys | yesNo | Ela perde o interesse pelos brinquedos rapidamente?',
  'socialCarefulWithToys | yesNo | É excessivamente cuidadosa com seus brinquedos?',
  'socialPlaymatesAge | long | Ela brinca com crianças da mesma idade, mais velhas ou mais novas?',
  'socialNewEnvironments | long | Ela se adapta bem em novos ambientes?',
  'emotionalMood | long | Humor e aspectos emocionais | Humor da criança no dia a dia / medos específicos / ansiedade / estresse e frustração / preocupações / insegurança / mudanças e novidades / dificuldades de falar sobre emoções',
  'emotionalBehavior | long | Comportamento e autorregulação | Comportamento agressivo / Impulsivo / seguir regras / concentração / comportamentos disruptivos',
  'routineChores | yesNo | A criança realiza alguma tarefa doméstica?',
  'routineWhichChores | long | Quais tarefas?',
  'routinePhysicalPunishment | yesNo | Ela recebe punição física quando faz algo errado ou se comporta de forma inadequada?',
  'routinePunishmentDetails | long | Detalhe a pergunta anterior, se necessário:',
  'routineReward | yesNo | Quando a criança faz algo certo, ela é recompensada por se comportar bem?',
  'routineRewardDetails | long | Detalhe a pergunta anterior, se necessário:',
  'routineCaregivers | long | Dinâmica familiar e cuidadores | Quem cuida da criança a maior parte do tempo / relação com a mãe / relação com o pai / relação do casal / relação da criança com outros parentes / relacionamento com os irmãos (se tiver)',
  'schoolDifficulties | yesNo | A criança apresenta dificuldades na escola?',
  'schoolDifficultiesDetails | long | Se sim, em que aspecto ou matéria?',
  'schoolLikesGoing | yesNo | Ela gosta de ir à escola?',
  'schoolComplains | yesNo | Ela reclama de algo relacionado à escola?',
  'schoolComplaintDetails | long | Se sim, o que?',
  'schoolHomeworkSchedule | yesNo | Há um horário determinado para as tarefas escolares?',
  'schoolParentsHelpStudy | yesNo | Os pais estudam com a criança?',
  'schoolGradePressure | long | Como é a cobrança com as notas?',
  'schoolNotes | long | Mais alguma observação escolar?',
  'familyDisorders | long | Alguém da família tem transtornos psicológicos? Qual?',
  'familyTrauma | long | Há algum histórico de trauma ou algo que a criança tenha relatado? | Ela foi exposta a algum evento traumático?',
  'familyOtherNotes | long | Algo importante que não abordamos?',
]

/** The table of SPEC-019, in the same form. */
const ADULT_QUESTIONS = [
  'interviewDate | date required | Data da entrevista',
  'emergencyContact | short | Quem avisar em caso de emergência? | Nome e relação com a pessoa',
  'emergencyPhone | phone | Em caso de emergência, qual número ligar?',
  'maritalStatus | short | Estado civil',
  'education | short | Escolaridade',
  'occupation | short | Profissão ou ocupação',
  'household | long | Com quem mora?',
  'mainComplaint | long required | O que motivou a busca por atendimento? | Nas palavras da pessoa, sempre que possível',
  'referral | long | Como chegou ao atendimento? | Iniciativa própria ou de outra pessoa / quem encaminhou e com que objetivo',
  'expectations | long | O que espera do acompanhamento?',
  'complaintOnset | long | Quando e como começou? | O que acontecia na época / possíveis fatores que desencadearam',
  'complaintEvolution | long | Como evoluiu até hoje? | Frequência / intensidade / períodos de melhora e de piora',
  'complaintImpact | long | Como afeta a vida da pessoa? | Trabalho / estudos / relações / autocuidado',
  'complaintAttempts | long | O que já tentou para lidar com isso?',
  'healthConditions | long | Tem ou teve problemas de saúde importantes? | Doenças / cirurgias / internações',
  'medications | long | Usa algum medicamento? | Qual / dose / quem prescreveu / há quanto tempo',
  'previousTreatment | long | Já fez acompanhamento psicológico ou psiquiátrico? | Quando / por quanto tempo / motivo / como foi',
  'currentTreatment | yesNo | Está em acompanhamento com outro profissional de saúde?',
  'currentTreatmentDetails | long | Se sim, com quem e para quê?',
  'sleep | long | Como é o sono? | Horários / qualidade / mudanças recentes',
  'eating | long | Como é a alimentação? | Apetite / mudanças recentes de peso',
  'physicalActivity | long | Pratica atividade física?',
  'substances | long | Faz uso de álcool, tabaco ou outras substâncias? | Quais / frequência / quantidade / se já trouxe prejuízos',
  'routineAndLeisure | long | Como é um dia comum e o que faz para descansar ou se divertir?',
  'childhood | long | Como foi a infância? | Desenvolvimento / escola / amizades / ambiente em casa',
  'adolescence | long | Como foi a adolescência?',
  'adultLife | long | Quais foram os acontecimentos mais marcantes da vida adulta? | Mudanças / perdas / conquistas',
  'difficultExperiences | long | Viveu alguma situação de violência, abuso ou trauma que queira relatar? | Registre só o necessário para o acompanhamento',
  'familyOfOrigin | long | Quem faz parte da família de origem? | Pais / irmãos / outras pessoas que cuidaram dela',
  'familyRelationships | long | Como são ou foram essas relações?',
  'familyMentalHealth | long | Há histórico de transtornos mentais, dependência de substâncias ou suicídio na família?',
  'partner | long | Tem ou teve relacionamentos afetivos importantes? | Situação atual / como é a relação',
  'children | long | Tem filhos? | Idades / como é a relação',
  'supportNetwork | long | Com quem pode contar? | Amigos / família / comunidade',
  'sexuality | long | Há algo sobre sexualidade que queira trazer? | Só se for importante para a demanda',
  'spirituality | long | Religião ou espiritualidade tem um papel importante na vida da pessoa? | Só se ela quiser relatar',
  'work | long | Como é a relação com o trabalho ou os estudos? | Trajetória / satisfação / dificuldades / relações',
  'livingConditions | long | Como estão a moradia e a situação financeira? | Se há preocupações nessas áreas',
  'mood | long | Como tem se sentido na maior parte do tempo? | Humor / ansiedade / irritação / medos / preocupações',
  'selfDescription | long | Como a pessoa se descreve? | Jeito de ser / como lida com pressão, críticas e frustrações',
  'strengths | long | Quais são seus pontos fortes e interesses?',
  'suicidalThoughts | yesNo | Já pensou em se machucar ou em tirar a própria vida?',
  'suicidalThoughtsDetails | long | Se sim, quando, com que frequência, e houve plano ou tentativa?',
  'currentViolence | yesNo | Está vivendo alguma situação de violência ou ameaça?',
  'currentViolenceDetails | long | Se sim, qual?',
  'safetyMeasures | long | Que cuidados foram combinados? | Pessoas de apoio / serviços acionados / encaminhamentos',
  'initialGoals | long | Objetivos iniciais do trabalho | O que foi combinado com a pessoa',
  'otherNotes | long | Algo importante que não abordamos?',
]

const save = (answers: unknown, finish = false) => validate(anamnesisSaveSchema, { revision: 0, answers, finish })
const saveAdult = (answers: unknown, finish = false) => validate(anamnesisSaveSchema, { model: 'adult', revision: 0, answers, finish })

function questionsIn(model: AnamnesisModelId) {
  return ANAMNESIS_MODELS[model].sections
    .flatMap((section) => section.questions)
    .map(({ id, kind, required, label, help }) => [id, required ? `${kind} required` : kind, label, help].filter(Boolean).join(' | '))
}

// SPEC-009 · Fill in the anamnesis of a patient
describe('anamnesis', () => {
  it('AC-1 · the model has the ten sections in order', () => {
    // Act
    const titles = ANAMNESIS_MODELS.child_adolescent.sections.map((section) => section.title)

    // Assert
    expect(titles).toEqual([
      'Identificação',
      'Queixa Principal',
      'Aspectos Familiares',
      'Sono',
      'Alimentação',
      'Interações e Relações Sociais',
      'Aspectos Emocionais',
      'Rotina Familiar',
      'Escolar',
      'Antecedentes Familiares',
    ])
  })

  it('AC-1 · the model has the questions of the spec, in order', () => {
    // Act
    const questions = questionsIn('child_adolescent')

    // Assert
    expect(questions).toEqual(QUESTIONS)
  })

  it('AC-5 · drops half of an emoji, which the database refuses, and keeps a whole one', () => {
    // Act
    const result = save({ sleepNotes: 'Dorme bem \ud83d e acorda 😀' })

    // Assert
    expect(result).toMatchObject({ success: true, data: { answers: { sleepNotes: 'Dorme bem  e acorda 😀' } } })
  })

  it('AC-5 · keeps a text as typed, line breaks included, and a phone as digits', () => {
    // Act
    const result = save({ mainComplaint: ' Medo de escuro.\n\nDesde março. ', emergencyPhone: '(11) 91234-5678' })

    // Assert
    expect(result).toMatchObject({
      success: true,
      data: { answers: { mainComplaint: ' Medo de escuro.\n\nDesde março. ', emergencyPhone: '11912345678' } },
    })
  })

  it.each([[''], ['  \n '], [null], ['\0']])('AC-6 · %j is no answer', (value) => {
    // Act
    const result = save({ sleepNotes: value, plannedChild: value })

    // Assert
    expect(result).toMatchObject({ success: true, data: { answers: {} } })
  })

  it.each([
    ['school', 'a'.repeat(200)],
    ['sleepNotes', 'a'.repeat(5000)],
    ['plannedChild', 'no'],
    ['interviewDate', todayInSaoPaulo()],
  ])('AC-13 · accepts %s at the limit of its rule', (id, value) => {
    // Act
    const result = save({ [id]: value })

    // Assert
    expect(result).toMatchObject({ success: true, data: { answers: { [id]: value } } })
  })

  it.each([
    ['school', 'a'.repeat(201), ANAMNESIS_MESSAGES.short],
    ['sleepNotes', 'a'.repeat(5001), ANAMNESIS_MESSAGES.long],
    ['plannedChild', 'talvez', ANAMNESIS_MESSAGES.yesNo],
    ['plannedChild', 'toString', ANAMNESIS_MESSAGES.yesNo],
    ['plannedChild', true, ANAMNESIS_MESSAGES.yesNo],
    ['interviewDate', '2026-02-30', ANAMNESIS_MESSAGES.date],
    ['interviewDate', addDays(todayInSaoPaulo(), 1), ANAMNESIS_MESSAGES.date],
    ['emergencyPhone', '1234', ANAMNESIS_MESSAGES.phone],
    ['nome_paciente', 'Maria', ANAMNESIS_MESSAGES.unknownQuestion],
  ])('AC-13 · refuses %s with %j', (id, value, message) => {
    // Act
    const result = save({ [id]: value })

    // Assert
    expect(result).toEqual({ success: false, fields: { [`answers.${id}`]: message } })
  })

  it('AC-9 · finishing needs the date of the interview and the main complaint', () => {
    // Act
    const result = save({ school: 'Escola Azul' }, true)

    // Assert
    expect(result).toEqual({
      success: false,
      fields: { 'answers.interviewDate': ANAMNESIS_MESSAGES.required, 'answers.mainComplaint': ANAMNESIS_MESSAGES.required },
    })
  })

  it.each([[undefined], [-1], [1.5], ['1']])('AC-14 · refuses the revision %j', (revision) => {
    // Act
    const result = validate(anamnesisSaveSchema, { revision, answers: {} })

    // Assert
    expect(result).toEqual({ success: false, fields: { revision: ANAMNESIS_MESSAGES.revision } })
  })
})

// SPEC-010 · Print and correct the anamnesis
describe('anamnesis correction', () => {
  it('AC-3 · the same answers in another order are no change', () => {
    // Act
    const same = sameAnswers({ school: 'Azul', sleepNotes: 'Bem' }, { sleepNotes: 'Bem', school: 'Azul' })

    // Assert
    expect(same).toBe(true)
  })

  it.each([
    ['changed', { school: 'Verde' }],
    ['taken out', {}],
    ['added', { school: 'Azul', sleepNotes: 'Bem' }],
  ])('AC-3 · an answer %s is a change', (_, answers) => {
    // Act
    const same = sameAnswers({ school: 'Azul' }, answers)

    // Assert
    expect(same).toBe(false)
  })

  it('AC-4 · a correction cannot take out a required answer', () => {
    // Act
    const result = validate(anamnesisCorrectionSchema, { revision: 1, answers: { interviewDate: '2026-12-01', mainComplaint: ' ' } })

    // Assert
    expect(result).toEqual({ success: false, fields: { 'answers.mainComplaint': ANAMNESIS_MESSAGES.required } })
  })
})

// SPEC-019 · Choose the anamnesis model of each patient
describe('anamnesis models', () => {
  it('AC-1 · each model has the name, the title and the description of the spec', () => {
    // Act
    const texts = Object.entries(ANAMNESIS_MODELS).map(([id, { name, title, description }]) => [id, name, title, description])

    // Assert
    expect(texts).toEqual([
      ['child_adolescent', 'Infantojuvenil', 'Anamnese infantojuvenil', 'Para crianças e adolescentes, respondida com a família.'],
      ['adult', 'Adulto', 'Anamnese de adulto', 'Para adultos: demanda, saúde, história de vida, relações e trabalho.'],
    ])
  })

  it.each([
    [17, 'child_adolescent'],
    [18, 'adult'],
  ])('AC-1 · at %i years old, the model selected is %s', (age, model) => {
    // Act
    const suggested = suggestedAnamnesisModel(age)

    // Assert
    expect(suggested).toBe(model)
  })

  it('AC-5 · the adult model has the twelve sections in order', () => {
    // Act
    const titles = ANAMNESIS_MODELS.adult.sections.map((section) => section.title)

    // Assert
    expect(titles).toEqual([
      'Identificação',
      'Demanda',
      'História da queixa',
      'Saúde',
      'Hábitos e rotina',
      'História de vida',
      'Família de origem',
      'Relações e rede de apoio',
      'Trabalho e condições de vida',
      'Aspectos emocionais',
      'Segurança',
      'Fechamento',
    ])
  })

  it('AC-5 · the adult model has the questions of the spec, in order', () => {
    // Act
    const questions = questionsIn('adult')

    // Assert
    expect(questions).toEqual(ADULT_QUESTIONS)
  })

  it.each(Object.keys(ANAMNESIS_MODELS) as AnamnesisModelId[])('AC-5 · no question of %s repeats the id of another', (model) => {
    // Act
    const ids = questionsIn(model).map((question) => question.split(' | ')[0])

    // Assert
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('AC-6 · without a model, a save is of the child and adolescent one', () => {
    // Act
    const result = save({ school: 'Escola Azul' })

    // Assert
    expect(result).toMatchObject({ success: true, data: { model: 'child_adolescent', answers: { school: 'Escola Azul' } } })
  })

  it('AC-6 · a save keeps the model sent', () => {
    // Act
    const result = saveAdult({ occupation: 'Professora' })

    // Assert
    expect(result).toEqual({ success: true, data: { model: 'adult', revision: 0, answers: { occupation: 'Professora' }, finish: false } })
  })

  it('AC-8 · refuses a question of the other model', () => {
    // Act
    const result = saveAdult({ school: 'Escola Azul' })

    // Assert
    expect(result).toEqual({ success: false, fields: { 'answers.school': ANAMNESIS_MESSAGES.unknownQuestion } })
  })

  it('AC-9 · finishing the adult one needs its two required answers', () => {
    // Act
    const result = saveAdult({ occupation: 'Professora' }, true)

    // Assert
    expect(result).toEqual({
      success: false,
      fields: { 'answers.interviewDate': ANAMNESIS_MESSAGES.required, 'answers.mainComplaint': ANAMNESIS_MESSAGES.required },
    })
  })

  it('AC-9 · the adult one is finished with only the two required answers', () => {
    // Act
    const result = saveAdult({ interviewDate: '2026-12-01', mainComplaint: 'Ansiedade no trabalho.' }, true)

    // Assert
    expect(result).toMatchObject({ success: true, data: { finish: true } })
  })

  it.each([
    ['save', anamnesisSaveSchema],
    ['correction', anamnesisCorrectionSchema],
  ])('AC-14 · a %s refuses a model that does not exist', (_, schema) => {
    // Act
    const results = ['couple', 'toString', '', null, 1].map((model) => validate(schema, { model, revision: 1, answers: {} }))

    // Assert
    expect(results).toEqual(results.map(() => ({ success: false, fields: { model: ANAMNESIS_MESSAGES.model } })))
  })

  it('SPEC-010 AC-3 · an answer of the adult model that changed is a change', () => {
    // Act
    const same = sameAnswers({ occupation: 'Professora' }, { occupation: 'Diretora' })

    // Assert
    expect(same).toBe(false)
  })
})
