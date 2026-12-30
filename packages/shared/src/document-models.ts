// The parts and the fields of each psychological document (SPEC-026), from the structure of Resolution CFP 6/2019

export const DOCUMENT_TYPES = ['declaration', 'certificate', 'report', 'assessment', 'opinion'] as const
export type DocumentType = (typeof DOCUMENT_TYPES)[number]

export type DocumentFieldKind = 'line' | 'text' | 'date' | 'validity' | 'check'

export interface DocumentField {
  /** Fixed: it names the value in what is stored. */
  id: string
  label: string
  kind: DocumentFieldKind
  hint?: string
  /** What is said when it is empty; a field without it is optional. */
  required?: string
}

export interface DocumentPart {
  title: string
  intro?: string
  /** Notes under the fields. */
  notes?: string[]
  fields: DocumentField[]
}

export interface DocumentModel {
  name: string
  /** "relatório", in "Emitir relatório" */
  short: string
  /** "Emitida" or "Emitido": the gender of the name of the document, never of who is in care. */
  feminine: boolean
  description: string
  warning: string
  /** Under the title of the form. */
  about: string
  /** Beside the form, when there is something to say. */
  aside?: { title: string; text: string }
  defaultValidity: Validity
  /** Whether the delivery needs an interview, only records it, or has nothing to do with it. */
  interview: 'required' | 'optional' | 'none'
  parts: DocumentPart[]
}

export const VALIDITIES = ['30 dias', '60 dias', '90 dias', '6 meses', '1 ano'] as const
export type Validity = (typeof VALIDITIES)[number]

const PROFESSIONAL_NAME = 'Nome completo ou nome social.'
const REQUIRED_TEXT = 'Escreva esta parte.'

const name = (label: string): DocumentField => ({ id: 'name', label, kind: 'line', hint: PROFESSIONAL_NAME, required: 'Informe o nome.' })
const requestedBy: DocumentField = { id: 'requestedBy', label: 'Quem pediu', kind: 'line', required: 'Informe quem pediu o documento.' }
const purpose: DocumentField = { id: 'purpose', label: 'Finalidade', kind: 'line', required: 'Informe a finalidade.' }
const place: DocumentField = { id: 'place', label: 'Local', kind: 'line', hint: 'Cidade onde o documento é emitido.', required: 'Informe o local.' }
const validity = (label: string, hint?: string): DocumentField => ({ id: 'validity', label, kind: 'validity', hint, required: 'Escolha a validade.' })
const text = (id: string, hint?: string): DocumentField => ({ id, label: 'Texto', kind: 'text', hint, required: REQUIRED_TEXT })

const demand: DocumentPart = {
  title: 'Descrição da demanda',
  intro: 'O que motivou a busca, quem deu as informações e por que o documento foi pedido.',
  fields: [text('demand', 'Escreva só o necessário para responder ao pedido.')],
}
const conclusion: DocumentPart = {
  title: 'Conclusão e validade',
  intro: 'O que se conclui e até quando vale.',
  fields: [
    text('conclusion', 'Sem afirmar o que a análise não sustenta.'),
    validity('Validade do conteúdo', 'Vai escrita no último parágrafo.'),
    place,
    { id: 'secrecy', label: 'Incluir aviso de sigilo e de uso só para esta finalidade', kind: 'check' },
  ],
}
const identification = (intro: string, fields: DocumentField[]): DocumentPart => ({ title: 'Identificação', intro, fields })
const procedure = (intro: string, resources: Pick<DocumentField, 'label' | 'hint'>): DocumentPart => ({
  title: 'Procedimento',
  intro,
  notes: ['Encontros e duração vêm da agenda. Confira antes de seguir.'],
  fields: [
    { id: 'meetings', label: 'Encontros', kind: 'line', required: 'Informe quantos encontros houve.' },
    { id: 'duration', label: 'Duração de cada um', kind: 'line', required: 'Informe a duração.' },
    { id: 'heard', label: 'Pessoas ouvidas', kind: 'line', required: 'Informe quem foi ouvido.' },
    { id: 'resources', kind: 'text', required: REQUIRED_TEXT, ...resources },
  ],
})
const references = (intro: string): DocumentPart => ({
  title: 'Referências',
  intro,
  fields: [
    { id: 'references', label: 'Referências', kind: 'text', hint: 'Saem em nota ou no fim do documento.', required: 'Sem referências, o documento não pode ser emitido.' },
  ],
})

const REPORT_IDENTIFICATION = identification('De quem trata, quem pediu e para quê.', [name('Pessoa atendida'), requestedBy, purpose])

export const DOCUMENT_MODELS: Record<DocumentType, DocumentModel> = {
  declaration: {
    name: 'Declaração',
    short: 'declaração',
    feminine: true,
    description: 'Informa comparecimento, dias, horários e tempo de acompanhamento.',
    warning: 'Não pode citar sintomas nem estados psicológicos.',
    about: 'Os dados do acompanhamento já vêm preenchidos.',
    aside: { title: 'O que não entra', text: 'Sintomas, situações ou estados psicológicos não podem aparecer em uma declaração.' },
    defaultValidity: '30 dias',
    interview: 'optional',
    parts: [
      {
        title: 'Declaração',
        fields: [
          name('Nome no documento'),
          purpose,
          { id: 'since', label: 'Acompanhamento desde', kind: 'date', required: 'Informe uma data válida, até hoje.' },
          { id: 'until', label: 'Acompanhamento até', kind: 'date', hint: 'Em branco enquanto o acompanhamento continua.' },
          { id: 'schedule', label: 'Dias e horários', kind: 'line', hint: 'Opcional. Sai no texto como está aqui.' },
          place,
          validity('Validade'),
        ],
      },
    ],
  },
  certificate: {
    name: 'Atestado psicológico',
    short: 'atestado',
    feminine: false,
    description: 'Certifica uma condição psicológica, para justificar falta, aptidão ou afastamento.',
    warning: 'Exige avaliação psicológica feita por você.',
    about: 'Ateste só o que você verificou em uma avaliação psicológica.',
    aside: { title: 'Texto sem parágrafos', text: 'O atestado sai em texto corrido, para evitar adulteração.' },
    defaultValidity: '30 dias',
    interview: 'optional',
    parts: [
      {
        title: 'Atestado',
        fields: [
          name('Nome no documento'),
          requestedBy,
          purpose,
          { id: 'condition', label: 'Condição constatada', kind: 'text', required: 'Escreva a condição constatada.' },
          { id: 'cid', label: 'CID (opcional)', kind: 'line' },
          place,
          validity('Validade'),
          {
            id: 'evaluated',
            label: 'Fiz a avaliação psicológica e tenho o registro',
            kind: 'check',
            required: 'O atestado só pode ser emitido com uma avaliação psicológica feita por você.',
          },
        ],
      },
    ],
  },
  report: {
    name: 'Relatório psicológico',
    short: 'relatório',
    feminine: false,
    description: 'Conta o trabalho feito: demanda, procedimento, análise e conclusão.',
    warning: 'Não serve para dar diagnóstico.',
    about: 'Conta o trabalho feito com a pessoa atendida.',
    defaultValidity: '6 meses',
    interview: 'required',
    parts: [
      REPORT_IDENTIFICATION,
      demand,
      procedure('O que foi feito para chegar às informações.', { label: 'Recursos e referencial teórico' }),
      {
        title: 'Análise',
        intro: 'O que se observou, com base teórica.',
        notes: ['O relatório não serve para dar diagnóstico. Para isso, use o laudo.'],
        fields: [text('analysis', 'Não copie as evoluções: escreva só o necessário.')],
      },
      conclusion,
    ],
  },
  assessment: {
    name: 'Laudo psicológico',
    short: 'laudo',
    feminine: false,
    description: 'Apresenta o resultado de uma avaliação psicológica.',
    warning: 'Exige as referências usadas.',
    about: 'Resultado de uma avaliação psicológica.',
    defaultValidity: '6 meses',
    interview: 'required',
    parts: [
      REPORT_IDENTIFICATION,
      demand,
      procedure('O que foi feito na avaliação.', {
        label: 'Testes, técnicas e referencial teórico',
        hint: 'Cite o nome dos testes, sem anexar folhas de resposta: elas ficam guardadas só com você.',
      }),
      {
        title: 'Análise',
        intro: 'O que se observou, com base teórica.',
        fields: [text('analysis', 'Não copie as evoluções: escreva só o necessário.')],
      },
      conclusion,
      references('Obrigatórias no laudo.'),
    ],
  },
  opinion: {
    name: 'Parecer psicológico',
    short: 'parecer',
    feminine: false,
    description: 'Responde tecnicamente a uma pergunta ou a um documento questionado.',
    warning: 'Não resulta de atendimento nem de avaliação. Exige referências.',
    about: 'Resposta técnica a uma pergunta. Não resulta de atendimento.',
    defaultValidity: '6 meses',
    interview: 'none',
    parts: [
      identification('Quem pergunta, para quê e quem responde.', [
        { id: 'subject', label: 'Assunto', kind: 'line', required: 'Informe o assunto.' },
        requestedBy,
        purpose,
        { id: 'qualification', label: 'Sua titulação', kind: 'line', required: 'Informe a sua titulação.' },
      ]),
      demand,
      {
        title: 'Análise',
        intro: 'A resposta técnica, ponto a ponto.',
        fields: [text('analysis', 'Baseie cada resposta em referência técnica.')],
      },
      conclusion,
      references('Obrigatórias no parecer.'),
    ],
  },
}

export function documentFields(type: DocumentType) {
  return DOCUMENT_MODELS[type].parts.flatMap(({ fields }) => fields)
}

/** The position of the part a field is in. */
export function partOf(type: DocumentType, fieldId: string) {
  return DOCUMENT_MODELS[type].parts.findIndex(({ fields }) => fields.some(({ id }) => id === fieldId))
}
