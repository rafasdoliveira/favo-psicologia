import { AUTH_MESSAGES, RECORD_COPY_MESSAGES } from '@favo/shared'
import type { PsychologicalDocument, RecordCopySummary } from '@favo/shared'
import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, documentsApi, patientsApi } from '@/lib/api'
import { NOW } from '@/pages/care/fixtures'
import { adult, child } from '@/pages/patients/fixtures'
import { WithDrawers } from '@/test/WithDrawers'
import { PatientRoutes } from '@/pages/patients/PatientRoutes'
import { choose } from '@/test/choose'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { ACCOUNT, NO_DOCUMENTS } from './fixtures'
import { signerOf } from './signer'

const BASE = '/patients/p1/documents'
const ALL = ['identification', 'care', 'anamnesis', 'notes', 'documents']

const copy = (id = 'c1'): PsychologicalDocument => ({
  id,
  type: 'record',
  status: 'issued',
  revision: 1,
  savedAt: NOW.toISOString(),
  content: { requestedBy: 'patient' },
  issuedOn: '2026-12-30',
  page: {
    title: 'Prontuário psicológico',
    subtitle: 'De 09/03/2026 a 30/12/2026. Gerado em 30/12/2026.',
    sections: [{ title: '1. Evoluções', blocks: [{ label: '16/12/2026, 14:00', text: 'Texto da sessão.' }] }],
    place: null,
    date: '2026-12-30',
    signer: signerOf(ACCOUNT),
  },
  delivery: null,
})

describe('SPEC-027 · copy of the whole record', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    vi.spyOn(patientsApi, 'get').mockResolvedValue(adult)
    vi.spyOn(documentsApi, 'list').mockResolvedValue(NO_DOCUMENTS)
    vi.spyOn(documentsApi, 'get').mockImplementation((_, id) => Promise.resolve(copy(id)))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const open = (address: string) => renderAt(address, '*', <WithDrawers><PatientRoutes /></WithDrawers>)

  async function openForm() {
    const prepare = vi.spyOn(documentsApi, 'prepareRecord').mockImplementation((_, { id }) => Promise.resolve(copy(id)))
    const { user } = open(`${BASE}/record`)
    const button = await screen.findByRole('button', { name: 'Gerar prontuário' })
    return { user, prepare, make: () => user.click(button) }
  }

  it.each<[string, RecordCopySummary, string[]]>([
    ['without a copy', NO_DOCUMENTS.recordCopy, [RECORD_COPY_MESSAGES.right]],
    ['with one to deliver', { latest: { id: 'c1', issuedOn: '2026-12-30', deliveredOn: null }, deliveredOn: null }, ['Cópia gerada em 30/12/2026, falta entregar.']],
    ['with one delivered', { latest: { id: 'c1', issuedOn: '2026-12-29', deliveredOn: '2026-12-30' }, deliveredOn: '2026-12-30' }, ['Última cópia entregue em 30/12/2026.']],
  ])('AC-8 · says how it stands %s', async (_, recordCopy, texts) => {
    // Arrange
    vi.mocked(documentsApi.list).mockResolvedValue({ documents: [], recordCopy })

    // Act
    open(BASE)

    // Assert
    const box = within(await screen.findByRole('region', { name: 'Prontuário completo' }))
    for (const text of texts) expect(box.getByText(text)).toBeInTheDocument()
    expect(box.getByRole('link', { name: 'Preparar prontuário' })).toHaveAttribute('href', `${BASE}/record`)
    expect(box.queryByRole('link', { name: 'Ver cópia' }) !== null).toBe(recordCopy.latest !== null)
  })

  it('AC-1, AC-2 · makes the copy with everything and opens it', async () => {
    // Arrange
    const { prepare, make } = await openForm()
    expect(screen.getByText('Materiais e resultados de testes psicológicos ficam em pasta separada, só sua.')).toBeInTheDocument()

    // Act
    await make()

    // Assert
    expect(await findToast(RECORD_COPY_MESSAGES.made)).toBeInTheDocument()
    expect(prepare).toHaveBeenCalledExactlyOnceWith('p1', { id: expect.any(String), requestedBy: 'patient', from: null, to: null, parts: ALL })
    expect(await screen.findByRole('heading', { name: 'Prontuário de Mari' })).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent(`${BASE}/${prepare.mock.calls[0][1].id}`)
  })

  it('AC-3 · with nothing marked says so and sends nothing', async () => {
    // Arrange
    const { user, prepare, make } = await openForm()
    for (const box of screen.getAllByRole('checkbox')) await user.click(box)

    // Act
    await make()

    // Assert
    expect(screen.getByRole('group', { name: 'O que entra' })).toHaveAccessibleDescription(RECORD_COPY_MESSAGES.parts)
    expect(prepare).not.toHaveBeenCalled()
  })

  it('AC-4 · sends the last 12 months', async () => {
    // Arrange
    const { user, prepare, make } = await openForm()
    await choose(user, 'Período', 'Últimos 12 meses')

    // Act
    await make()

    // Assert
    expect(prepare.mock.calls[0][1]).toMatchObject({ from: '2025-12-30', to: '2026-12-30' })
  })

  it.each([
    ['', '30/12/2026'],
    ['', ''],
    ['20/12/2026', '10/12/2026'],
  ])('AC-4 · refuses the dates from %j to %j', async (from, to) => {
    // Arrange
    const { user, prepare, make } = await openForm()
    await choose(user, 'Período', 'Escolher datas')
    fireEvent.change(screen.getByLabelText('De'), { target: { value: from } })
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: to } })

    // Act
    await make()

    // Assert
    expect(screen.getByLabelText(from ? 'Até' : 'De')).toHaveAccessibleDescription(RECORD_COPY_MESSAGES.period)
    expect(prepare).not.toHaveBeenCalled()
  })

  it('AC-9, AC-11 · a failure keeps what was chosen, and trying again asks for the same copy', async () => {
    // Arrange
    const { user, prepare, make } = await openForm()
    prepare.mockRejectedValueOnce(new ApiRequestError(0, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected }))
    await user.click(screen.getByLabelText('Anamnese'))
    await make()
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
    expect(screen.getByLabelText('Anamnese')).not.toBeChecked()

    // Act
    await make()

    // Assert
    expect(await findToast(RECORD_COPY_MESSAGES.made)).toBeInTheDocument()
    expect(prepare.mock.calls[1]).toEqual(prepare.mock.calls[0])
  })

  it('AC-7 · the copy warns that it is confidential, and prints under a title without the name', async () => {
    // Act
    open(`${BASE}/c1`)

    // Assert
    expect(await screen.findByRole('heading', { name: 'Contém dados sigilosos' })).toBeInTheDocument()
    expect(screen.getByText('Entregue só ao paciente ou ao responsável legal.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Imprimir com protocolo' })).toBeInTheDocument()
    expect(screen.getByRole('article')).toHaveTextContent('16/12/2026, 14:00Texto da sessão.')
    expect(document.title).toBe('Prontuário psicológico')
  })

  it('AC-7 · is delivered only to the patient or the guardian', async () => {
    // Arrange
    vi.mocked(patientsApi.get).mockResolvedValue(child)
    const { user } = open(`${BASE}/c1/delivery`)
    expect(await screen.findByLabelText('Nome de quem recebeu')).toHaveValue('Paula Lima')

    // Act
    await user.click(screen.getByLabelText('Entregue a'))

    // Assert
    expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['Paciente', 'Responsável legal'])
  })
})
