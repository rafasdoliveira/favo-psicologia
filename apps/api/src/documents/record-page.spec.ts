import { ANAMNESIS_MODELS, RECORD_PARTS } from '@favo/shared'
import { recordPage, type RecordContent } from './record-page'

const YES_NO = ANAMNESIS_MODELS.adult.sections.flatMap(({ questions }) => questions).find(({ kind }) => kind === 'yesNo')!
const EMPTY: RecordContent = {
  patient: { name: 'Marina Duarte', socialName: null, birthDate: '1980-05-14', guardians: [] },
  care: { goals: [], referrals: [], closings: [] },
  anamnesis: null,
  notes: [],
  documents: [],
}
const FULL: RecordContent = {
  patient: { ...EMPTY.patient, socialName: 'Mari', guardians: [{ name: 'Paula Lima', relationship: 'Mãe', phone: '11912345678' }] },
  care: {
    goals: [
      { version: 1, demand: 'Antiga', goals: 'Antigos', reviewOn: null, savedAt: '2026-03-09T13:00:00.000Z' },
      { version: 2, demand: 'Medo de dirigir.', goals: 'Dirigir na estrada.', reviewOn: null, savedAt: '2026-09-09T13:00:00.000Z' },
    ],
    referrals: [
      { id: 'r1', area: 'psychiatry', date: '2026-06-01', professional: 'Dra. Rute', reason: 'Avaliar o sono.', continues: true, savedAt: '2026-06-01T13:00:00.000Z' },
    ],
    closings: [
      { reason: 'goals_reached', date: '2026-10-01', summary: 'Dirige sozinha.', savedAt: '2026-10-01T13:00:00.000Z', resumedAt: '2026-11-03T13:00:00.000Z' },
    ],
  },
  anamnesis: { model: 'adult', answers: { [YES_NO.id]: 'yes' }, finished: false },
  // 00:30 of the 17th in UTC, still the 16th in Brasília
  notes: [{ sessionAt: new Date('2026-12-17T00:30:00Z'), text: 'Texto da sessão.' }],
  documents: [{ type: 'declaration', issuedOn: '2026-08-10' }],
}
const OPTIONS = { parts: [...RECORD_PARTS], from: '2026-03-09', to: '2026-12-30', signer: { name: 'Helena Prado', crp: '06/123456' }, date: '2026-12-30' }

describe('SPEC-027 · recordPage', () => {
  it('AC-2, AC-5 · writes every part, in order', () => {
    // Act
    const page = recordPage(FULL, OPTIONS)

    // Assert
    expect(page).toEqual({
      title: 'Prontuário psicológico',
      subtitle: 'De 09/03/2026 a 30/12/2026. Gerado em 30/12/2026.',
      place: null,
      date: '2026-12-30',
      signer: OPTIONS.signer,
      sections: [
        {
          title: '1. Identificação',
          blocks: [
            { label: 'Nome completo', text: 'Marina Duarte' },
            { label: 'Nome social', text: 'Mari' },
            { label: 'Data de nascimento', text: '14/05/1980' },
            { label: 'Responsáveis', text: 'Paula Lima, Mãe, (11) 91234-5678' },
          ],
        },
        {
          title: '2. Demanda, objetivos e encerramento',
          blocks: [
            { label: 'Demanda', text: 'Medo de dirigir.' },
            { label: 'Objetivos', text: 'Dirigir na estrada.' },
            { label: 'Encaminhamento em 01/06/2026', text: 'Psiquiatria, Dra. Rute\nAvaliar o sono.' },
            { label: 'Encerramento em 01/10/2026', text: 'Motivo: Objetivos alcançados\nDirige sozinha.\nAcompanhamento retomado em 03/11/2026.' },
          ],
        },
        {
          title: '3. Anamnese',
          blocks: [
            { label: null, text: 'Anamnese ainda não finalizada.' },
            { label: YES_NO.label, text: 'Sim' },
          ],
        },
        { title: '4. Evoluções', blocks: [{ label: '16/12/2026, 21:30', text: 'Texto da sessão.' }] },
        { title: '5. Documentos emitidos', blocks: [{ label: null, text: 'Declaração, 10/08/2026.' }] },
      ],
    })
  })

  it('AC-3 · numbers only the parts chosen', () => {
    // Act
    const page = recordPage(FULL, { ...OPTIONS, parts: ['identification', 'notes'] })

    // Assert
    expect(page.sections.map(({ title }) => title)).toEqual(['1. Identificação', '2. Evoluções'])
  })

  it('AC-5 · says when a part has nothing', () => {
    // Act
    const page = recordPage(EMPTY, OPTIONS)

    // Assert
    expect(page.sections.slice(1).map(({ blocks }) => blocks)).toEqual(Array(4).fill([{ label: null, text: 'Nenhum registro.' }]))
  })
})
