import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { validate } from './auth.js'
import { DOCUMENT_MODELS, DOCUMENT_TYPES, documentFields, partOf } from './document-models.js'
import { documentPage, placeAndDate } from './document-text.js'
import type { DocumentContent } from './document-text.js'
import { deliveryProblems, deliverySchema, DOCUMENT_MESSAGES, documentCreateSchema, documentProblems, documentSubtitle, draftSavedText, issuedNotice, issuedText, startContent } from './documents.js'
import type { DocumentDefaults, DocumentSummary } from './documents.js'
import type { DocumentType } from './document-models.js'

const TODAY = '2026-12-30'
const SIGNED = { signer: { name: 'Helena Prado', crp: '06/123456' }, date: TODAY }
const DEFAULTS: DocumentDefaults = {
  name: 'Marina Duarte',
  requestedBy: 'Marina Duarte',
  since: '2026-03-09',
  until: '',
  schedule: 'às segundas-feiras, das 09:00 às 09:50',
  place: 'São Paulo',
  meetings: '38',
  duration: '50 minutos',
  demand: 'Medo de dirigir.',
}
const DECLARATION: DocumentContent = { ...startContent('declaration', DEFAULTS), purpose: 'Comprovação junto à empresa' }
const CERTIFICATE: DocumentContent = {
  ...startContent('certificate', DEFAULTS),
  purpose: 'Justificar afastamento do trabalho',
  condition: 'Estado de exaustão.',
  evaluated: 'yes',
}
const complete = (type: DocumentType): DocumentContent =>
  Object.fromEntries(documentFields(type).map(({ id, kind }) => [id, startContent(type, DEFAULTS)[id] || (kind === 'date' ? DEFAULTS.since : `Valor de ${id}`)]))
const paragraphs = (type: DocumentType, content: DocumentContent) =>
  documentPage(type, content, SIGNED).sections.flatMap(({ blocks }) => blocks.map(({ text }) => text))

describe('SPEC-026 · text of the documents', () => {
  it('AC-2 · writes a declaration of a care that goes on', () => {
    // Act
    const page = documentPage('declaration', DECLARATION, SIGNED)

    // Assert
    expect(page.sections[0].blocks.map(({ text }) => text)).toEqual([
      'Declaro, para comprovação junto à empresa, que Marina Duarte está em acompanhamento psicológico desde 9 de março de 2026, às segundas-feiras, das 09:00 às 09:50, em São Paulo.',
      'Esta declaração vale por 30 dias.',
    ])
    expect(placeAndDate(page)).toBe('São Paulo, 30 de dezembro de 2026.')
    expect(page.signer).toEqual(SIGNED.signer)
  })

  it.each([
    ['2026-12-30', 'esteve em acompanhamento psicológico de 9 de março de 2026 a 30 de dezembro de 2026, em São Paulo.'],
    ['2026-03-09', 'compareceu a atendimento psicológico em 9 de março de 2026, em São Paulo.'],
  ])('AC-3 · writes a declaration until %s', (until, expected) => {
    // Act
    const [text] = paragraphs('declaration', { ...DECLARATION, until, schedule: '' })

    // Assert
    expect(text).toBe(`Declaro, para comprovação junto à empresa, que Marina Duarte ${expected}`)
  })

  it('AC-4 · writes a certificate in one paragraph, whatever was typed', () => {
    // Act
    const text = paragraphs('certificate', { ...CERTIFICATE, condition: 'Estado de exaustão.\n\nAfastamento por 5 dias.', cid: 'Z73.0' })

    // Assert
    expect(text).toEqual([
      'Atesto, a pedido da própria pessoa e para justificar afastamento do trabalho, que Marina Duarte passou por avaliação psicológica realizada por mim e que foi constatada a seguinte condição: Estado de exaustão. Afastamento por 5 dias (CID Z73.0). Este atestado vale por 30 dias e não pode ser usado para outra finalidade.',
    ])
  })

  it('AC-4 · names who asked, when it is another person, and leaves the CID out when it is empty', () => {
    // Act
    const [text] = paragraphs('certificate', { ...CERTIFICATE, requestedBy: 'Escola Aurora' })

    // Assert
    expect(text).toContain('Atesto, a pedido de Escola Aurora e para')
    expect(text).not.toContain('CID')
  })

  it.each<[DocumentType, string[]]>([
    ['report', ['1. Identificação', '2. Descrição da demanda', '3. Procedimento', '4. Análise', '5. Conclusão']],
    ['assessment', ['1. Identificação', '2. Descrição da demanda', '3. Procedimento', '4. Análise', '5. Conclusão', '6. Referências']],
    ['opinion', ['1. Identificação', '2. Descrição da demanda', '3. Análise', '4. Conclusão', '5. Referências']],
  ])('AC-5 · writes the parts of the kind %s', (type, titles) => {
    // Act
    const page = documentPage(type, complete(type), SIGNED)

    // Assert
    expect(page.sections.map(({ title }) => title)).toEqual(titles)
  })

  it('AC-5 · an opinion says what it is about and who answers', () => {
    // Act
    const text = paragraphs('opinion', { ...complete('opinion'), subject: 'Uso de um teste', requestedBy: 'Vara de Família', qualification: 'Mestre em Psicologia' })

    // Assert
    expect(text.slice(0, 2)).toEqual([
      'Assunto: Uso de um teste. A pedido de Vara de Família. Finalidade: Valor de purpose.',
      'Autoria: Helena Prado, Mestre em Psicologia, CRP 06/123456.',
    ])
  })

  it.each([
    ['yes', true],
    ['', false],
  ])('AC-9 · the warning of secrecy goes only when marked (%j)', (secrecy, expected) => {
    // Act
    const text = paragraphs('report', { ...complete('report'), secrecy })

    // Assert
    expect(text.includes('Documento sigiloso, para uso só na finalidade informada.')).toBe(expected)
    expect(text.at(-1)).toBe('O conteúdo deste documento vale por 6 meses.')
  })

  it('AC-2 · leaves a gap in the preview for what was not filled in', () => {
    // Act
    const [text] = paragraphs('declaration', {})

    // Assert
    expect(text).toBe('Declaro, para _____, que _____ está em acompanhamento psicológico desde _____, em _____.')
  })
})

describe('SPEC-026 · what a document needs', () => {
  it.each(DOCUMENT_TYPES)('AC-10 · a complete %s can be issued', (type) => {
    // Act
    const problems = documentProblems(type, complete(type), TODAY)

    // Assert
    expect(problems).toEqual({})
  })

  it('AC-10 · says each field that is missing', () => {
    // Act
    const problems = documentProblems('declaration', { until: '2026-02-30' }, TODAY)

    // Assert
    expect(problems).toEqual({
      name: 'Informe o nome.',
      purpose: 'Informe a finalidade.',
      since: DOCUMENT_MESSAGES.date,
      until: DOCUMENT_MESSAGES.date,
      place: 'Informe o local.',
      validity: 'Escolha a validade.',
    })
  })

  it.each([
    ['to come', { since: '2026-12-31' }, { since: DOCUMENT_MESSAGES.date }],
    ['that ends before it starts', { until: '2026-03-08' }, { until: DOCUMENT_MESSAGES.period }],
  ])('AC-10 · refuses a period %s', (_, changes, expected) => {
    // Act
    const problems = documentProblems('declaration', { ...DECLARATION, ...changes }, TODAY)

    // Assert
    expect(problems).toEqual(expected)
  })

  it('AC-4 · a certificate needs the assessment to have been made', () => {
    // Act
    const problems = documentProblems('certificate', { ...CERTIFICATE, evaluated: '' }, TODAY)

    // Assert
    expect(Object.keys(problems)).toEqual(['evaluated'])
  })

  it.each(['assessment', 'opinion'] as const)('AC-10 · the kind %s needs the references', (type) => {
    // Act
    const problems = documentProblems(type, { ...complete(type), references: ' ' }, TODAY)

    // Assert
    expect(problems).toEqual({ references: 'Sem referências, o documento não pode ser emitido.' })
    expect(partOf(type, 'references')).toBe(DOCUMENT_MODELS[type].parts.length - 1)
  })

  it('AC-7 · a draft keeps only the fields of its kind, and refuses a text too long', () => {
    // Arrange
    const id = '3f0c9a52-6f0e-4b69-9a51-0d9f5c1a7e10'

    // Act
    const results = [{ demand: ' Texto ', other: 'x' }, { demand: 'a'.repeat(20_001) }].map((content) =>
      validate(documentCreateSchema, { id, type: 'report', content }),
    )

    // Assert
    expect(results[0]).toMatchObject({ success: true, data: { content: { demand: 'Texto', analysis: '' } } })
    expect(results[0]).not.toHaveProperty('data.content.other')
    expect(results[1]).toEqual({ success: false, fields: { demand: DOCUMENT_MESSAGES.textLimit } })
  })
})

describe('SPEC-026 · delivery', () => {
  const DELIVERY = { date: TODAY, to: 'patient', name: 'Marina Duarte', protocolSigned: true, interview: false, interviewReason: null } as const

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-30T13:42:00Z') })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    ['report', { interviewReason: DOCUMENT_MESSAGES.interviewReason }],
    ['assessment', { interviewReason: DOCUMENT_MESSAGES.interviewReason }],
    ['declaration', {}],
    ['opinion', {}],
  ] as const)('AC-16 · the kind %s without the interview', (type, expected) => {
    // Act
    const problems = deliveryProblems(type, TODAY, DELIVERY)

    // Assert
    expect(problems).toEqual(expected)
  })

  it('AC-17 · refuses a delivery before the issue', () => {
    // Act
    const problems = deliveryProblems('declaration', TODAY, { ...DELIVERY, date: '2026-12-29' })

    // Assert
    expect(problems).toEqual({ date: DOCUMENT_MESSAGES.deliveryDate })
  })

  it('AC-17 · says what is missing', () => {
    // Act
    const result = validate(deliverySchema, { ...DELIVERY, date: '2026-12-31', to: '', name: ' ' })

    // Assert
    expect(result).toEqual({
      success: false,
      fields: { date: DOCUMENT_MESSAGES.deliveryDate, to: DOCUMENT_MESSAGES.recipient, name: DOCUMENT_MESSAGES.recipientName },
    })
  })

  const summary = (changes: Partial<DocumentSummary>): DocumentSummary => ({
    id: 'd1',
    type: 'declaration',
    status: 'draft',
    purpose: 'Comprovação junto à empresa',
    requestedBy: 'Marina Duarte',
    startedOn: '2026-12-28',
    issuedOn: null,
    deliveredOn: null,
    ...changes,
  })

  it.each<[Partial<DocumentSummary>, string]>([
    [{ type: 'report' }, 'Pedido por Marina Duarte. Começado em 28/12/2026.'],
    [{ purpose: '' }, 'Começada em 28/12/2026.'],
    [{ issuedOn: '2026-12-28' }, 'Comprovação junto à empresa. Emitida em 28/12/2026.'],
    [{ issuedOn: TODAY, deliveredOn: TODAY }, 'Comprovação junto à empresa. Emitida e entregue em 30/12/2026.'],
    [{ issuedOn: '2026-12-28', deliveredOn: TODAY }, 'Comprovação junto à empresa. Emitida em 28/12/2026 e entregue em 30/12/2026.'],
  ])('AC-15, AC-18 · the list says %j', (changes, expected) => {
    // Act
    const result = documentSubtitle(summary(changes))

    // Assert
    expect(result).toBe(expected)
  })

  it('AC-9 · names what was issued with the gender of the document', () => {
    // Act
    const texts = [issuedNotice('declaration'), issuedNotice('report'), issuedText('report', TODAY)]

    // Assert
    expect(texts).toEqual(['Declaração emitida.', 'Relatório emitido.', 'Emitido em 30/12/2026. Para corrigir, emita outro: este continua guardado.'])
  })

  it('AC-5 · says when the draft was saved', () => {
    // Act
    const texts = ['2026-12-30T13:42:00Z', '2026-12-29T13:42:00Z'].map(draftSavedText)

    // Assert
    expect(texts).toEqual(['Rascunho salvo às 10:42.', 'Rascunho salvo em 29/12/2026 às 10:42.'])
  })
})
