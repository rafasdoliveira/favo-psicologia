import { type AnamnesisSection, date, long, phone, short, yesNo } from './anamnesis-question.js'

/** The child and adolescent model (SPEC-009), with the texts of the prototype. */
export const CHILD_SECTIONS: AnamnesisSection[] = [
  {
    title: 'Identificação',
    questions: [
      { ...date('interviewDate', 'Data da entrevista'), required: true },
      phone('emergencyPhone', 'Em caso de emergência, qual número ligar?'),
      short('school', 'Qual o nome da escola que estuda?'),
      short('schoolGrade', 'Qual série (escolar) cursa atualmente?'),
    ],
  },
  {
    title: 'Queixa Principal',
    questions: [
      { ...long('mainComplaint', 'Qual é a queixa que motivou o acompanhamento?', 'Tempo de duração da queixa / Possíveis causas relacionadas à queixa / Históricos ou episódios prévios associados'), required: true },
      long('expectedSolutions', 'Soluções esperadas no tratamento', 'Expectativas da família e quais pontos são prioridade para "resolver" nesse momento'),
    ],
  },
  {
    title: 'Aspectos Familiares',
    questions: [
      yesNo('plannedChild', 'A criança foi planejada ou desejada?'),
      yesNo('pregnancyAccepted', 'A gestação foi bem aceita?'),
      long('pregnancyAndBirth', 'Como foi a gestação? Parto normal ou cesárea?', 'Inclua as experiências psicológicas da mãe durante a gestação'),
    ],
  },
  {
    title: 'Sono',
    questions: [
      yesNo('sleepGoodQuality', 'A criança tem uma boa qualidade de sono?'),
      yesNo('sleepMovesALot', 'Ela se movimenta muito enquanto dorme?'),
      yesNo('sleepNightmares', 'A criança costuma ter pesadelos?'),
      yesNo('sleepTalks', 'Ela fala enquanto está dormindo?'),
      yesNo('sleepGrindsTeeth', 'Ela range os dentes durante o sono?'),
      yesNo('sleepWalks', 'A criança é sonâmbula?'),
      yesNo('sleepInsomnia', 'A criança apresenta insônia?'),
      yesNo('sleepAlone', 'A criança dorme sozinha?'),
      yesNo('sleepGoesToParentsBed', 'Ela costuma sair da cama e ir para a cama dos pais?'),
      short('sleepBedtime', 'Qual o horário em que a criança costuma dormir?'),
      short('sleepWakeUpTime', 'Qual o horário em que ela costuma acordar?'),
      long('sleepNotes', 'Outras observações sobre o sono'),
    ],
  },
  {
    title: 'Alimentação',
    questions: [
      yesNo('eatingRejectedFood', 'Ela rejeitou algum tipo de alimento?'),
      long('eatingHabits', 'Como é a alimentação da criança?'),
      yesNo('eatingReceivesHelp', 'Ela recebe ajuda para se alimentar?'),
      yesNo('eatingFamilyMeals', 'A família costuma se reunir para as refeições?'),
      long('eatingLunchAndDinner', 'Como são os almoços e jantares?'),
    ],
  },
  {
    title: 'Interações e Relações Sociais',
    questions: [
      yesNo('socialHasFriends', 'A criança tem amigos?'),
      yesNo('socialPrefersPlayingAlone', 'Ela prefere brincar sozinha?'),
      long('socialCompanions', 'Quem são as companhias da criança?'),
      long('socialRelationsWithChildren', 'Como ela se relaciona com outras crianças?'),
      long('socialBullying', 'A criança já foi vítima ou testemunhou bullying?', 'Na escola ou em outros ambientes'),
      long('socialDifficultyMakingFriends', 'Ela tem dificuldade para se adaptar ou iniciar amizades?', 'Se sim, como lida com isso?'),
      long('socialGroupReaction', 'Como a criança reage em situações de grupo ou atividades sociais com outras crianças?'),
      long('socialEmpathy', 'Ela demonstra empatia pelos outros, consegue perceber quando alguém está triste ou com dificuldades?'),
      long('socialCriticism', 'Como a criança lida com críticas ou repreensões?', 'Na escola ou em casa'),
      yesNo('socialLeadsPlay', 'Ela lidera durante as brincadeiras?'),
      long('socialDifficultyLosing', 'Tem dificuldade para perder ou ser contrariada?'),
      yesNo('socialLosesInterestInToys', 'Ela perde o interesse pelos brinquedos rapidamente?'),
      yesNo('socialCarefulWithToys', 'É excessivamente cuidadosa com seus brinquedos?'),
      long('socialPlaymatesAge', 'Ela brinca com crianças da mesma idade, mais velhas ou mais novas?'),
      long('socialNewEnvironments', 'Ela se adapta bem em novos ambientes?'),
    ],
  },
  {
    title: 'Aspectos Emocionais',
    questions: [
      long('emotionalMood', 'Humor e aspectos emocionais', 'Humor da criança no dia a dia / medos específicos / ansiedade / estresse e frustração / preocupações / insegurança / mudanças e novidades / dificuldades de falar sobre emoções'),
      long('emotionalBehavior', 'Comportamento e autorregulação', 'Comportamento agressivo / Impulsivo / seguir regras / concentração / comportamentos disruptivos'),
    ],
  },
  {
    title: 'Rotina Familiar',
    questions: [
      yesNo('routineChores', 'A criança realiza alguma tarefa doméstica?'),
      long('routineWhichChores', 'Quais tarefas?'),
      yesNo('routinePhysicalPunishment', 'Ela recebe punição física quando faz algo errado ou se comporta de forma inadequada?'),
      long('routinePunishmentDetails', 'Detalhe a pergunta anterior, se necessário:'),
      yesNo('routineReward', 'Quando a criança faz algo certo, ela é recompensada por se comportar bem?'),
      long('routineRewardDetails', 'Detalhe a pergunta anterior, se necessário:'),
      long('routineCaregivers', 'Dinâmica familiar e cuidadores', 'Quem cuida da criança a maior parte do tempo / relação com a mãe / relação com o pai / relação do casal / relação da criança com outros parentes / relacionamento com os irmãos (se tiver)'),
    ],
  },
  {
    title: 'Escolar',
    questions: [
      yesNo('schoolDifficulties', 'A criança apresenta dificuldades na escola?'),
      long('schoolDifficultiesDetails', 'Se sim, em que aspecto ou matéria?'),
      yesNo('schoolLikesGoing', 'Ela gosta de ir à escola?'),
      yesNo('schoolComplains', 'Ela reclama de algo relacionado à escola?'),
      long('schoolComplaintDetails', 'Se sim, o que?'),
      yesNo('schoolHomeworkSchedule', 'Há um horário determinado para as tarefas escolares?'),
      yesNo('schoolParentsHelpStudy', 'Os pais estudam com a criança?'),
      long('schoolGradePressure', 'Como é a cobrança com as notas?'),
      long('schoolNotes', 'Mais alguma observação escolar?'),
    ],
  },
  {
    title: 'Antecedentes Familiares',
    questions: [
      long('familyDisorders', 'Alguém da família tem transtornos psicológicos? Qual?'),
      long('familyTrauma', 'Há algum histórico de trauma ou algo que a criança tenha relatado?', 'Ela foi exposta a algum evento traumático?'),
      long('familyOtherNotes', 'Algo importante que não abordamos?'),
    ],
  },
]
