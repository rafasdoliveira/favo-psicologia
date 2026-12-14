export type TipoCampo = 'text' | 'textarea' | 'sim-nao' | 'date' | 'tel'

export interface Pergunta {
  id: string
  label: string
  tipo: TipoCampo
  descricao?: string
  obrigatorio?: boolean
}

export interface Secao {
  id: string
  titulo: string
  descricao?: string
  perguntas: Pergunta[]
}

export type Respostas = Record<string, string>

export interface AgendamentoDados {
  data: string           // datetime-local: "2026-06-25T10:00"
  tipoRegistro: string
  duracao: string        // minutos, ex: "50"
  valor: string          // ex: "200"
  statusPagamento: string
  observacoes: string
}

export interface Anamnese {
  id: string
  tipo: 'infantojuvenil'
  psicologoId: string
  psicologoNome?: string | null
  atendimentoId: string | null
  respostas: Respostas
  createdAt: string
  updatedAt: string
}

export const TEMPLATE_INFANTOJUVENIL: Secao[] = [
  {
    id: 'identificacao',
    titulo: 'Identificação',
    perguntas: [
      { id: 'nome_paciente',      label: 'Nome completo do(a) paciente',                    tipo: 'text', obrigatorio: true },
      { id: 'nome_responsaveis',  label: 'Nome dos responsáveis',                           tipo: 'text', obrigatorio: true },
      { id: 'data_entrevista',    label: 'Data da entrevista',                              tipo: 'date', obrigatorio: true },
      { id: 'idade',              label: 'Qual a idade da criança?',                        tipo: 'text' },
      { id: 'data_nascimento',    label: 'Data de nascimento',                              tipo: 'date' },
      { id: 'cpf',                label: 'CPF',                                             tipo: 'text' },
      { id: 'telefone_emergencia',label: 'Em caso de emergência, qual número ligar?',       tipo: 'tel' },
      { id: 'escola',             label: 'Qual o nome da escola que estuda?',               tipo: 'text' },
      { id: 'serie_escolar',      label: 'Qual série (escolar) cursa atualmente?',          tipo: 'text' },
    ],
  },
  {
    id: 'queixa',
    titulo: 'Queixa Principal',
    perguntas: [
      {
        id: 'queixa_principal',
        label: 'Qual é a queixa que motivou o acompanhamento?',
        tipo: 'textarea',
        descricao: 'Tempo de duração da queixa / Possíveis causas relacionadas à queixa / Históricos ou episódios prévios associados',
      },
      {
        id: 'solucoes_esperadas',
        label: 'Soluções esperadas no tratamento',
        tipo: 'textarea',
        descricao: 'Expectativas da família e quais pontos são prioridade para "resolver" nesse momento',
      },
    ],
  },
  {
    id: 'aspectos_familiares',
    titulo: 'Aspectos Familiares',
    perguntas: [
      { id: 'crianca_planejada', label: 'A criança foi planejada ou desejada?', tipo: 'sim-nao' },
      { id: 'gestacao_aceita',   label: 'A gestação foi bem aceita?',           tipo: 'sim-nao' },
      {
        id: 'como_foi_gestacao',
        label: 'Como foi a gestação? Parto normal ou cesárea?',
        tipo: 'textarea',
        descricao: 'Inclua as experiências psicológicas da mãe durante a gestação',
      },
    ],
  },
  {
    id: 'sono',
    titulo: 'Sono',
    perguntas: [
      { id: 'sono_qualidade',      label: 'A criança tem uma boa qualidade de sono?',                     tipo: 'sim-nao' },
      { id: 'sono_movimenta',      label: 'Ela se movimenta muito enquanto dorme?',                       tipo: 'sim-nao' },
      { id: 'sono_pesadelos',      label: 'A criança costuma ter pesadelos?',                             tipo: 'sim-nao' },
      { id: 'sono_fala',           label: 'Ela fala enquanto está dormindo?',                             tipo: 'sim-nao' },
      { id: 'sono_range_dentes',   label: 'Ela range os dentes durante o sono?',                         tipo: 'sim-nao' },
      { id: 'sono_sonambula',      label: 'A criança é sonâmbula?',                                      tipo: 'sim-nao' },
      { id: 'sono_insonia',        label: 'A criança apresenta insônia?',                                 tipo: 'sim-nao' },
      { id: 'sono_sozinha',        label: 'A criança dorme sozinha?',                                     tipo: 'sim-nao' },
      { id: 'sono_vai_cama_pais',  label: 'Ela costuma sair da cama e ir para a cama dos pais?',         tipo: 'sim-nao' },
      { id: 'sono_horario_dormir', label: 'Qual o horário em que a criança costuma dormir?',              tipo: 'text' },
      { id: 'sono_horario_acordar',label: 'Qual o horário em que ela costuma acordar?',                   tipo: 'text' },
      { id: 'sono_observacoes',    label: 'Outras observações sobre o sono',                              tipo: 'textarea' },
    ],
  },
  {
    id: 'alimentacao',
    titulo: 'Alimentação',
    perguntas: [
      { id: 'alim_rejeicao', label: 'Ela rejeitou algum tipo de alimento?',                    tipo: 'sim-nao' },
      { id: 'alim_como_e',   label: 'Como é a alimentação da criança?',                        tipo: 'textarea' },
      { id: 'alim_ajuda',    label: 'Ela recebe ajuda para se alimentar?',                     tipo: 'sim-nao' },
      { id: 'alim_reuniao',  label: 'A família costuma se reunir para as refeições?',           tipo: 'sim-nao' },
      { id: 'alim_refeicoes',label: 'Como são os almoços e jantares?',                         tipo: 'textarea' },
    ],
  },
  {
    id: 'social',
    titulo: 'Interações e Relações Sociais',
    perguntas: [
      { id: 'social_tem_amigos',     label: 'A criança tem amigos?',                tipo: 'sim-nao' },
      { id: 'social_brinca_sozinha', label: 'Ela prefere brincar sozinha?',         tipo: 'sim-nao' },
      { id: 'social_companhias',     label: 'Quem são as companhias da criança?',   tipo: 'textarea' },
      { id: 'social_relaciona',      label: 'Como ela se relaciona com outras crianças?', tipo: 'textarea' },
      {
        id: 'social_bullying',
        label: 'A criança já foi vítima ou testemunhou bullying?',
        tipo: 'textarea',
        descricao: 'Na escola ou em outros ambientes',
      },
      {
        id: 'social_dif_amizades',
        label: 'Ela tem dificuldade para se adaptar ou iniciar amizades?',
        tipo: 'textarea',
        descricao: 'Se sim, como lida com isso?',
      },
      { id: 'social_reacao_grupo',   label: 'Como a criança reage em situações de grupo ou atividades sociais com outras crianças?', tipo: 'textarea' },
      { id: 'social_empatia',        label: 'Ela demonstra empatia pelos outros, consegue perceber quando alguém está triste ou com dificuldades?', tipo: 'textarea' },
      {
        id: 'social_criticas',
        label: 'Como a criança lida com críticas ou repreensões?',
        tipo: 'textarea',
        descricao: 'Na escola ou em casa',
      },
      { id: 'social_lidera',          label: 'Ela lidera durante as brincadeiras?',                    tipo: 'sim-nao' },
      { id: 'social_dif_perder',      label: 'Tem dificuldade para perder ou ser contrariada?',        tipo: 'textarea' },
      { id: 'social_perde_interesse', label: 'Ela perde o interesse pelos brinquedos rapidamente?',    tipo: 'sim-nao' },
      { id: 'social_cuidadosa_brinq', label: 'É excessivamente cuidadosa com seus brinquedos?',       tipo: 'sim-nao' },
      { id: 'social_brinca_com',      label: 'Ela brinca com crianças da mesma idade, mais velhas ou mais novas?', tipo: 'textarea' },
      { id: 'social_novos_ambientes', label: 'Ela se adapta bem em novos ambientes?',                 tipo: 'textarea' },
    ],
  },
  {
    id: 'emocional',
    titulo: 'Aspectos Emocionais',
    perguntas: [
      {
        id: 'emocional_humor',
        label: 'Humor e aspectos emocionais',
        tipo: 'textarea',
        descricao: 'Humor da criança no dia a dia / medos específicos / ansiedade / estresse e frustração / preocupações / insegurança / mudanças e novidades / dificuldades de falar sobre emoções',
      },
      {
        id: 'emocional_comportamento',
        label: 'Comportamento e autorregulação',
        tipo: 'textarea',
        descricao: 'Comportamento agressivo / Impulsivo / seguir regras / concentração / comportamentos disruptivos',
      },
    ],
  },
  {
    id: 'rotina',
    titulo: 'Rotina Familiar',
    perguntas: [
      { id: 'rotina_tarefa_dom',        label: 'A criança realiza alguma tarefa doméstica?',                                      tipo: 'sim-nao' },
      { id: 'rotina_quais_tarefas',     label: 'Quais tarefas?',                                                                  tipo: 'textarea' },
      { id: 'rotina_punicao_fisica',    label: 'Ela recebe punição física quando faz algo errado ou se comporta de forma inadequada?', tipo: 'sim-nao' },
      { id: 'rotina_punicao_detalhe',   label: 'Detalhe a pergunta anterior, se necessário:',                                    tipo: 'textarea' },
      { id: 'rotina_recompensa',        label: 'Quando a criança faz algo certo, ela é recompensada por se comportar bem?',      tipo: 'sim-nao' },
      { id: 'rotina_recompensa_detalhe',label: 'Detalhe a pergunta anterior, se necessário:',                                    tipo: 'textarea' },
      {
        id: 'rotina_cuidadores',
        label: 'Dinâmica familiar e cuidadores',
        tipo: 'textarea',
        descricao: 'Quem cuida da criança a maior parte do tempo / relação com a mãe / relação com o pai / relação do casal / relação da criança com outros parentes / relacionamento com os irmãos (se tiver)',
      },
    ],
  },
  {
    id: 'escolar',
    titulo: 'Escolar',
    perguntas: [
      { id: 'escolar_dificuldades',     label: 'A criança apresenta dificuldades na escola?',          tipo: 'sim-nao' },
      { id: 'escolar_dif_aspecto',      label: 'Se sim, em que aspecto ou matéria?',                  tipo: 'textarea' },
      { id: 'escolar_gosta',            label: 'Ela gosta de ir à escola?',                           tipo: 'sim-nao' },
      { id: 'escolar_reclama',          label: 'Ela reclama de algo relacionado à escola?',           tipo: 'sim-nao' },
      { id: 'escolar_reclama_detalhe',  label: 'Se sim, o que?',                                     tipo: 'textarea' },
      { id: 'escolar_horario_tarefas',  label: 'Há um horário determinado para as tarefas escolares?', tipo: 'sim-nao' },
      { id: 'escolar_pais_estudam',     label: 'Os pais estudam com a criança?',                     tipo: 'sim-nao' },
      { id: 'escolar_cobranca_notas',   label: 'Como é a cobrança com as notas?',                    tipo: 'textarea' },
      { id: 'escolar_observacoes',      label: 'Mais alguma observação escolar?',                    tipo: 'textarea' },
    ],
  },
  {
    id: 'antecedentes',
    titulo: 'Antecedentes Familiares',
    perguntas: [
      { id: 'antec_transtornos',  label: 'Alguém da família tem transtornos psicológicos? Qual?', tipo: 'textarea' },
      {
        id: 'antec_trauma',
        label: 'Há algum histórico de trauma ou algo que a criança tenha relatado?',
        tipo: 'textarea',
        descricao: 'Ela foi exposta a algum evento traumático?',
      },
      { id: 'antec_observacoes',  label: 'Algo importante que não abordamos?', tipo: 'textarea' },
    ],
  },
]
