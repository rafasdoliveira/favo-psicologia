import type { AnamnesisSection } from './anamnesis-model.js'

/** The adult model (SPEC-019), to be validated by a psychologist before production. */
export const ADULT_SECTIONS: AnamnesisSection[] = [
  {
    title: 'Identificação',
    questions: [
      { id: 'interviewDate', label: 'Data da entrevista', kind: 'date', required: true },
      { id: 'emergencyContact', label: 'Quem avisar em caso de emergência?', help: 'Nome e relação com a pessoa', kind: 'short' },
      { id: 'emergencyPhone', label: 'Em caso de emergência, qual número ligar?', kind: 'phone' },
      { id: 'maritalStatus', label: 'Estado civil', kind: 'short' },
      { id: 'education', label: 'Escolaridade', kind: 'short' },
      { id: 'occupation', label: 'Profissão ou ocupação', kind: 'short' },
      { id: 'household', label: 'Com quem mora?', kind: 'long' },
    ],
  },
  {
    title: 'Demanda',
    questions: [
      {
        id: 'mainComplaint',
        label: 'O que motivou a busca por atendimento?',
        help: 'Nas palavras da pessoa, sempre que possível',
        kind: 'long',
        required: true,
      },
      {
        id: 'referral',
        label: 'Como chegou ao atendimento?',
        help: 'Iniciativa própria ou de outra pessoa / quem encaminhou e com que objetivo',
        kind: 'long',
      },
      { id: 'expectations', label: 'O que espera do acompanhamento?', kind: 'long' },
    ],
  },
  {
    title: 'História da queixa',
    questions: [
      {
        id: 'complaintOnset',
        label: 'Quando e como começou?',
        help: 'O que acontecia na época / possíveis fatores que desencadearam',
        kind: 'long',
      },
      { id: 'complaintEvolution', label: 'Como evoluiu até hoje?', help: 'Frequência / intensidade / períodos de melhora e de piora', kind: 'long' },
      { id: 'complaintImpact', label: 'Como afeta a vida da pessoa?', help: 'Trabalho / estudos / relações / autocuidado', kind: 'long' },
      { id: 'complaintAttempts', label: 'O que já tentou para lidar com isso?', kind: 'long' },
    ],
  },
  {
    title: 'Saúde',
    questions: [
      { id: 'healthConditions', label: 'Tem ou teve problemas de saúde importantes?', help: 'Doenças / cirurgias / internações', kind: 'long' },
      { id: 'medications', label: 'Usa algum medicamento?', help: 'Qual / dose / quem prescreveu / há quanto tempo', kind: 'long' },
      {
        id: 'previousTreatment',
        label: 'Já fez acompanhamento psicológico ou psiquiátrico?',
        help: 'Quando / por quanto tempo / motivo / como foi',
        kind: 'long',
      },
      { id: 'currentTreatment', label: 'Está em acompanhamento com outro profissional de saúde?', kind: 'yesNo' },
      { id: 'currentTreatmentDetails', label: 'Se sim, com quem e para quê?', kind: 'long' },
    ],
  },
  {
    title: 'Hábitos e rotina',
    questions: [
      { id: 'sleep', label: 'Como é o sono?', help: 'Horários / qualidade / mudanças recentes', kind: 'long' },
      { id: 'eating', label: 'Como é a alimentação?', help: 'Apetite / mudanças recentes de peso', kind: 'long' },
      { id: 'physicalActivity', label: 'Pratica atividade física?', kind: 'long' },
      {
        id: 'substances',
        label: 'Faz uso de álcool, tabaco ou outras substâncias?',
        help: 'Quais / frequência / quantidade / se já trouxe prejuízos',
        kind: 'long',
      },
      { id: 'routineAndLeisure', label: 'Como é um dia comum e o que faz para descansar ou se divertir?', kind: 'long' },
    ],
  },
  {
    title: 'História de vida',
    questions: [
      { id: 'childhood', label: 'Como foi a infância?', help: 'Desenvolvimento / escola / amizades / ambiente em casa', kind: 'long' },
      { id: 'adolescence', label: 'Como foi a adolescência?', kind: 'long' },
      {
        id: 'adultLife',
        label: 'Quais foram os acontecimentos mais marcantes da vida adulta?',
        help: 'Mudanças / perdas / conquistas',
        kind: 'long',
      },
      {
        id: 'difficultExperiences',
        label: 'Viveu alguma situação de violência, abuso ou trauma que queira relatar?',
        help: 'Registre só o necessário para o acompanhamento',
        kind: 'long',
      },
    ],
  },
  {
    title: 'Família de origem',
    questions: [
      {
        id: 'familyOfOrigin',
        label: 'Quem faz parte da família de origem?',
        help: 'Pais / irmãos / outras pessoas que cuidaram dela',
        kind: 'long',
      },
      { id: 'familyRelationships', label: 'Como são ou foram essas relações?', kind: 'long' },
      { id: 'familyMentalHealth', label: 'Há histórico de transtornos mentais, dependência de substâncias ou suicídio na família?', kind: 'long' },
    ],
  },
  {
    title: 'Relações e rede de apoio',
    questions: [
      { id: 'partner', label: 'Tem ou teve relacionamentos afetivos importantes?', help: 'Situação atual / como é a relação', kind: 'long' },
      { id: 'children', label: 'Tem filhos?', help: 'Idades / como é a relação', kind: 'long' },
      { id: 'supportNetwork', label: 'Com quem pode contar?', help: 'Amigos / família / comunidade', kind: 'long' },
      { id: 'sexuality', label: 'Há algo sobre sexualidade que queira trazer?', help: 'Só se for importante para a demanda', kind: 'long' },
      {
        id: 'spirituality',
        label: 'Religião ou espiritualidade tem um papel importante na vida da pessoa?',
        help: 'Só se ela quiser relatar',
        kind: 'long',
      },
    ],
  },
  {
    title: 'Trabalho e condições de vida',
    questions: [
      {
        id: 'work',
        label: 'Como é a relação com o trabalho ou os estudos?',
        help: 'Trajetória / satisfação / dificuldades / relações',
        kind: 'long',
      },
      { id: 'livingConditions', label: 'Como estão a moradia e a situação financeira?', help: 'Se há preocupações nessas áreas', kind: 'long' },
    ],
  },
  {
    title: 'Aspectos emocionais',
    questions: [
      {
        id: 'mood',
        label: 'Como tem se sentido na maior parte do tempo?',
        help: 'Humor / ansiedade / irritação / medos / preocupações',
        kind: 'long',
      },
      {
        id: 'selfDescription',
        label: 'Como a pessoa se descreve?',
        help: 'Jeito de ser / como lida com pressão, críticas e frustrações',
        kind: 'long',
      },
      { id: 'strengths', label: 'Quais são seus pontos fortes e interesses?', kind: 'long' },
    ],
  },
  {
    title: 'Segurança',
    questions: [
      { id: 'suicidalThoughts', label: 'Já pensou em se machucar ou em tirar a própria vida?', kind: 'yesNo' },
      { id: 'suicidalThoughtsDetails', label: 'Se sim, quando, com que frequência, e houve plano ou tentativa?', kind: 'long' },
      { id: 'currentViolence', label: 'Está vivendo alguma situação de violência ou ameaça?', kind: 'yesNo' },
      { id: 'currentViolenceDetails', label: 'Se sim, qual?', kind: 'long' },
      {
        id: 'safetyMeasures',
        label: 'Que cuidados foram combinados?',
        help: 'Pessoas de apoio / serviços acionados / encaminhamentos',
        kind: 'long',
      },
    ],
  },
  {
    title: 'Fechamento',
    questions: [
      { id: 'initialGoals', label: 'Objetivos iniciais do trabalho', help: 'O que foi combinado com a pessoa', kind: 'long' },
      { id: 'otherNotes', label: 'Algo importante que não abordamos?', kind: 'long' },
    ],
  },
]
