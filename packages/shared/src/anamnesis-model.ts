/** How a question is answered: `short` and `long` are free text. */
export type AnswerKind = 'short' | 'long' | 'yesNo' | 'date' | 'phone'

export interface AnamnesisQuestion {
  /** The key of its answer, as stored: never change or reuse one. */
  id: string
  label: string
  help?: string
  kind: AnswerKind
  /** Needed to finish the anamnesis (SPEC-009, AC-9). */
  required?: true
}

export interface AnamnesisSection {
  title: string
  questions: AnamnesisQuestion[]
}

/** The child and adolescent model (SPEC-009), with the texts of the prototype. */
export const ANAMNESIS_SECTIONS: AnamnesisSection[] = [
  {
    title: 'Identificação',
    questions: [
      { id: 'interviewDate', label: 'Data da entrevista', kind: 'date', required: true },
      { id: 'emergencyPhone', label: 'Em caso de emergência, qual número ligar?', kind: 'phone' },
      { id: 'school', label: 'Qual o nome da escola que estuda?', kind: 'short' },
      { id: 'schoolGrade', label: 'Qual série (escolar) cursa atualmente?', kind: 'short' },
    ],
  },
  {
    title: 'Queixa Principal',
    questions: [
      {
        id: 'mainComplaint',
        label: 'Qual é a queixa que motivou o acompanhamento?',
        help: 'Tempo de duração da queixa / Possíveis causas relacionadas à queixa / Históricos ou episódios prévios associados',
        kind: 'long',
        required: true,
      },
      {
        id: 'expectedSolutions',
        label: 'Soluções esperadas no tratamento',
        help: 'Expectativas da família e quais pontos são prioridade para "resolver" nesse momento',
        kind: 'long',
      },
    ],
  },
  {
    title: 'Aspectos Familiares',
    questions: [
      { id: 'plannedChild', label: 'A criança foi planejada ou desejada?', kind: 'yesNo' },
      { id: 'pregnancyAccepted', label: 'A gestação foi bem aceita?', kind: 'yesNo' },
      {
        id: 'pregnancyAndBirth',
        label: 'Como foi a gestação? Parto normal ou cesárea?',
        help: 'Inclua as experiências psicológicas da mãe durante a gestação',
        kind: 'long',
      },
    ],
  },
  {
    title: 'Sono',
    questions: [
      { id: 'sleepGoodQuality', label: 'A criança tem uma boa qualidade de sono?', kind: 'yesNo' },
      { id: 'sleepMovesALot', label: 'Ela se movimenta muito enquanto dorme?', kind: 'yesNo' },
      { id: 'sleepNightmares', label: 'A criança costuma ter pesadelos?', kind: 'yesNo' },
      { id: 'sleepTalks', label: 'Ela fala enquanto está dormindo?', kind: 'yesNo' },
      { id: 'sleepGrindsTeeth', label: 'Ela range os dentes durante o sono?', kind: 'yesNo' },
      { id: 'sleepWalks', label: 'A criança é sonâmbula?', kind: 'yesNo' },
      { id: 'sleepInsomnia', label: 'A criança apresenta insônia?', kind: 'yesNo' },
      { id: 'sleepAlone', label: 'A criança dorme sozinha?', kind: 'yesNo' },
      { id: 'sleepGoesToParentsBed', label: 'Ela costuma sair da cama e ir para a cama dos pais?', kind: 'yesNo' },
      { id: 'sleepBedtime', label: 'Qual o horário em que a criança costuma dormir?', kind: 'short' },
      { id: 'sleepWakeUpTime', label: 'Qual o horário em que ela costuma acordar?', kind: 'short' },
      { id: 'sleepNotes', label: 'Outras observações sobre o sono', kind: 'long' },
    ],
  },
  {
    title: 'Alimentação',
    questions: [
      { id: 'eatingRejectedFood', label: 'Ela rejeitou algum tipo de alimento?', kind: 'yesNo' },
      { id: 'eatingHabits', label: 'Como é a alimentação da criança?', kind: 'long' },
      { id: 'eatingReceivesHelp', label: 'Ela recebe ajuda para se alimentar?', kind: 'yesNo' },
      { id: 'eatingFamilyMeals', label: 'A família costuma se reunir para as refeições?', kind: 'yesNo' },
      { id: 'eatingLunchAndDinner', label: 'Como são os almoços e jantares?', kind: 'long' },
    ],
  },
  {
    title: 'Interações e Relações Sociais',
    questions: [
      { id: 'socialHasFriends', label: 'A criança tem amigos?', kind: 'yesNo' },
      { id: 'socialPrefersPlayingAlone', label: 'Ela prefere brincar sozinha?', kind: 'yesNo' },
      { id: 'socialCompanions', label: 'Quem são as companhias da criança?', kind: 'long' },
      { id: 'socialRelationsWithChildren', label: 'Como ela se relaciona com outras crianças?', kind: 'long' },
      { id: 'socialBullying', label: 'A criança já foi vítima ou testemunhou bullying?', help: 'Na escola ou em outros ambientes', kind: 'long' },
      {
        id: 'socialDifficultyMakingFriends',
        label: 'Ela tem dificuldade para se adaptar ou iniciar amizades?',
        help: 'Se sim, como lida com isso?',
        kind: 'long',
      },
      { id: 'socialGroupReaction', label: 'Como a criança reage em situações de grupo ou atividades sociais com outras crianças?', kind: 'long' },
      {
        id: 'socialEmpathy',
        label: 'Ela demonstra empatia pelos outros, consegue perceber quando alguém está triste ou com dificuldades?',
        kind: 'long',
      },
      { id: 'socialCriticism', label: 'Como a criança lida com críticas ou repreensões?', help: 'Na escola ou em casa', kind: 'long' },
      { id: 'socialLeadsPlay', label: 'Ela lidera durante as brincadeiras?', kind: 'yesNo' },
      { id: 'socialDifficultyLosing', label: 'Tem dificuldade para perder ou ser contrariada?', kind: 'long' },
      { id: 'socialLosesInterestInToys', label: 'Ela perde o interesse pelos brinquedos rapidamente?', kind: 'yesNo' },
      { id: 'socialCarefulWithToys', label: 'É excessivamente cuidadosa com seus brinquedos?', kind: 'yesNo' },
      { id: 'socialPlaymatesAge', label: 'Ela brinca com crianças da mesma idade, mais velhas ou mais novas?', kind: 'long' },
      { id: 'socialNewEnvironments', label: 'Ela se adapta bem em novos ambientes?', kind: 'long' },
    ],
  },
  {
    title: 'Aspectos Emocionais',
    questions: [
      {
        id: 'emotionalMood',
        label: 'Humor e aspectos emocionais',
        help: 'Humor da criança no dia a dia / medos específicos / ansiedade / estresse e frustração / preocupações / insegurança / mudanças e novidades / dificuldades de falar sobre emoções',
        kind: 'long',
      },
      {
        id: 'emotionalBehavior',
        label: 'Comportamento e autorregulação',
        help: 'Comportamento agressivo / Impulsivo / seguir regras / concentração / comportamentos disruptivos',
        kind: 'long',
      },
    ],
  },
  {
    title: 'Rotina Familiar',
    questions: [
      { id: 'routineChores', label: 'A criança realiza alguma tarefa doméstica?', kind: 'yesNo' },
      { id: 'routineWhichChores', label: 'Quais tarefas?', kind: 'long' },
      {
        id: 'routinePhysicalPunishment',
        label: 'Ela recebe punição física quando faz algo errado ou se comporta de forma inadequada?',
        kind: 'yesNo',
      },
      { id: 'routinePunishmentDetails', label: 'Detalhe a pergunta anterior, se necessário:', kind: 'long' },
      { id: 'routineReward', label: 'Quando a criança faz algo certo, ela é recompensada por se comportar bem?', kind: 'yesNo' },
      { id: 'routineRewardDetails', label: 'Detalhe a pergunta anterior, se necessário:', kind: 'long' },
      {
        id: 'routineCaregivers',
        label: 'Dinâmica familiar e cuidadores',
        help: 'Quem cuida da criança a maior parte do tempo / relação com a mãe / relação com o pai / relação do casal / relação da criança com outros parentes / relacionamento com os irmãos (se tiver)',
        kind: 'long',
      },
    ],
  },
  {
    title: 'Escolar',
    questions: [
      { id: 'schoolDifficulties', label: 'A criança apresenta dificuldades na escola?', kind: 'yesNo' },
      { id: 'schoolDifficultiesDetails', label: 'Se sim, em que aspecto ou matéria?', kind: 'long' },
      { id: 'schoolLikesGoing', label: 'Ela gosta de ir à escola?', kind: 'yesNo' },
      { id: 'schoolComplains', label: 'Ela reclama de algo relacionado à escola?', kind: 'yesNo' },
      { id: 'schoolComplaintDetails', label: 'Se sim, o que?', kind: 'long' },
      { id: 'schoolHomeworkSchedule', label: 'Há um horário determinado para as tarefas escolares?', kind: 'yesNo' },
      { id: 'schoolParentsHelpStudy', label: 'Os pais estudam com a criança?', kind: 'yesNo' },
      { id: 'schoolGradePressure', label: 'Como é a cobrança com as notas?', kind: 'long' },
      { id: 'schoolNotes', label: 'Mais alguma observação escolar?', kind: 'long' },
    ],
  },
  {
    title: 'Antecedentes Familiares',
    questions: [
      { id: 'familyDisorders', label: 'Alguém da família tem transtornos psicológicos? Qual?', kind: 'long' },
      {
        id: 'familyTrauma',
        label: 'Há algum histórico de trauma ou algo que a criança tenha relatado?',
        help: 'Ela foi exposta a algum evento traumático?',
        kind: 'long',
      },
      { id: 'familyOtherNotes', label: 'Algo importante que não abordamos?', kind: 'long' },
    ],
  },
]
