import type { AnamnesisQuestion, AnamnesisSection, AnswerKind } from './anamnesis-model.js'

const question =
  (kind: AnswerKind) =>
  (id: string, label: string, help?: string): AnamnesisQuestion => ({ id, label, kind, ...(help && { help }) })

const [short, long, yesNo, date, phone] = [question('short'), question('long'), question('yesNo'), question('date'), question('phone')]

/** The adult model (SPEC-019), to be validated by a psychologist before production (#177). */
export const ADULT_SECTIONS: AnamnesisSection[] = [
  {
    title: 'Identificação',
    questions: [
      { ...date('interviewDate', 'Data da entrevista'), required: true },
      short('emergencyContact', 'Quem avisar em caso de emergência?', 'Nome e relação com a pessoa'),
      phone('emergencyPhone', 'Em caso de emergência, qual número ligar?'),
      short('maritalStatus', 'Estado civil'),
      short('education', 'Escolaridade'),
      short('occupation', 'Profissão ou ocupação'),
      long('household', 'Com quem mora?'),
    ],
  },
  {
    title: 'Demanda',
    questions: [
      { ...long('mainComplaint', 'O que motivou a busca por atendimento?', 'Nas palavras da pessoa, sempre que possível'), required: true },
      long('referral', 'Como chegou ao atendimento?', 'Iniciativa própria ou de outra pessoa / quem encaminhou e com que objetivo'),
      long('expectations', 'O que espera do acompanhamento?'),
    ],
  },
  {
    title: 'História da queixa',
    questions: [
      long('complaintOnset', 'Quando e como começou?', 'O que acontecia na época / possíveis fatores que desencadearam'),
      long('complaintEvolution', 'Como evoluiu até hoje?', 'Frequência / intensidade / períodos de melhora e de piora'),
      long('complaintImpact', 'Como afeta a vida da pessoa?', 'Trabalho / estudos / relações / autocuidado'),
      long('complaintAttempts', 'O que já tentou para lidar com isso?'),
    ],
  },
  {
    title: 'Saúde',
    questions: [
      long('healthConditions', 'Tem ou teve problemas de saúde importantes?', 'Doenças / cirurgias / internações'),
      long('medications', 'Usa algum medicamento?', 'Qual / dose / quem prescreveu / há quanto tempo'),
      long('previousTreatment', 'Já fez acompanhamento psicológico ou psiquiátrico?', 'Quando / por quanto tempo / motivo / como foi'),
      yesNo('currentTreatment', 'Está em acompanhamento com outro profissional de saúde?'),
      long('currentTreatmentDetails', 'Se sim, com quem e para quê?'),
    ],
  },
  {
    title: 'Hábitos e rotina',
    questions: [
      long('sleep', 'Como é o sono?', 'Horários / qualidade / mudanças recentes'),
      long('eating', 'Como é a alimentação?', 'Apetite / mudanças recentes de peso'),
      long('physicalActivity', 'Pratica atividade física?'),
      long('substances', 'Faz uso de álcool, tabaco ou outras substâncias?', 'Quais / frequência / quantidade / se já trouxe prejuízos'),
      long('routineAndLeisure', 'Como é um dia comum e o que faz para descansar ou se divertir?'),
    ],
  },
  {
    title: 'História de vida',
    questions: [
      long('childhood', 'Como foi a infância?', 'Desenvolvimento / escola / amizades / ambiente em casa'),
      long('adolescence', 'Como foi a adolescência?'),
      long('adultLife', 'Quais foram os acontecimentos mais marcantes da vida adulta?', 'Mudanças / perdas / conquistas'),
      long('difficultExperiences', 'Viveu alguma situação de violência, abuso ou trauma que queira relatar?', 'Registre só o necessário para o acompanhamento'),
    ],
  },
  {
    title: 'Família de origem',
    questions: [
      long('familyOfOrigin', 'Quem faz parte da família de origem?', 'Pais / irmãos / outras pessoas que cuidaram dela'),
      long('familyRelationships', 'Como são ou foram essas relações?'),
      long('familyMentalHealth', 'Há histórico de transtornos mentais, dependência de substâncias ou suicídio na família?'),
    ],
  },
  {
    title: 'Relações e rede de apoio',
    questions: [
      long('partner', 'Tem ou teve relacionamentos afetivos importantes?', 'Situação atual / como é a relação'),
      long('children', 'Tem filhos?', 'Idades / como é a relação'),
      long('supportNetwork', 'Com quem pode contar?', 'Amigos / família / comunidade'),
      long('sexuality', 'Há algo sobre sexualidade que queira trazer?', 'Só se for importante para a demanda'),
      long('spirituality', 'Religião ou espiritualidade tem um papel importante na vida da pessoa?', 'Só se ela quiser relatar'),
    ],
  },
  {
    title: 'Trabalho e condições de vida',
    questions: [
      long('work', 'Como é a relação com o trabalho ou os estudos?', 'Trajetória / satisfação / dificuldades / relações'),
      long('livingConditions', 'Como estão a moradia e a situação financeira?', 'Se há preocupações nessas áreas'),
    ],
  },
  {
    title: 'Aspectos emocionais',
    questions: [
      long('mood', 'Como tem se sentido na maior parte do tempo?', 'Humor / ansiedade / irritação / medos / preocupações'),
      long('selfDescription', 'Como a pessoa se descreve?', 'Jeito de ser / como lida com pressão, críticas e frustrações'),
      long('strengths', 'Quais são seus pontos fortes e interesses?'),
    ],
  },
  {
    title: 'Segurança',
    questions: [
      yesNo('suicidalThoughts', 'Já pensou em se machucar ou em tirar a própria vida?'),
      long('suicidalThoughtsDetails', 'Se sim, quando, com que frequência, e houve plano ou tentativa?'),
      yesNo('currentViolence', 'Está vivendo alguma situação de violência ou ameaça?'),
      long('currentViolenceDetails', 'Se sim, qual?'),
      long('safetyMeasures', 'Que cuidados foram combinados?', 'Pessoas de apoio / serviços acionados / encaminhamentos'),
    ],
  },
  {
    title: 'Fechamento',
    questions: [
      long('initialGoals', 'Objetivos iniciais do trabalho', 'O que foi combinado com a pessoa'),
      long('otherNotes', 'Algo importante que não abordamos?'),
    ],
  },
]
