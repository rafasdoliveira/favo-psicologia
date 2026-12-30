import { PATIENT_MESSAGES } from '@favo/shared'
import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anamnesesApi, ApiRequestError, billingApi, careApi, documentsApi, patientsApi, progressNotesApi } from '@/lib/api'
import { closedCare, NEW_CARE } from '@/pages/care/fixtures'
import { NO_DOCUMENTS, summary } from '@/pages/documents/fixtures'
import { billingList, NO_TOTALS } from '@/pages/finances/fixtures'
import { NOT_STARTED, progressNoteList } from '@/pages/records/fixtures'
import { renderAt } from '@/test/render'
import { adult, child } from './fixtures'
import { PatientRecordPage } from './PatientRecordPage'

function renderRecord(entry: Parameters<typeof renderAt>[0] = '/patients/p2') {
  return renderAt(entry, '/patients/:id', <PatientRecordPage />)
}

describe('PatientRecordPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-14T15:00:00Z'), shouldAdvanceTime: true })
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)
    vi.spyOn(careApi, 'get').mockResolvedValue(NEW_CARE)
    vi.spyOn(documentsApi, 'list').mockResolvedValue(NO_DOCUMENTS)
    vi.spyOn(progressNotesApi, 'list').mockResolvedValue(progressNoteList())
    vi.spyOn(billingApi, 'summary').mockResolvedValue(NO_TOTALS)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('AC-2 · shows each guardian with name, relationship and phone', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)

    // Act
    renderRecord()

    // Assert
    const guardians = await screen.findByRole('region', { name: 'Responsáveis' })
    const items = within(guardians).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Paula Lima · Mãe · (11) 3456-7890')
    expect(items[1]).toHaveTextContent('Carlos Lima · Pai · (21) 98765-4321')
  })

  it('AC-3 · shows the social name and the full name under "Nome civil"', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(adult)

    // Act
    renderRecord('/patients/p1')

    // Assert
    expect(await screen.findByRole('heading', { name: 'Mari' })).toBeInTheDocument()
    expect(screen.getByText('Nome civil').nextElementSibling).toHaveTextContent('Maria Oliveira')
  })

  it('SPEC-026 · AC-18 · shows the latest documents and leads to all of them', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    vi.mocked(documentsApi.list).mockResolvedValue({ ...NO_DOCUMENTS, documents: ['d1', 'd2', 'd3', 'd4'].map((id) => summary({ id })) })

    // Act
    renderRecord()

    // Assert
    const section = await screen.findByRole('region', { name: 'Documentos' })
    expect(await within(section).findAllByRole('listitem')).toHaveLength(3)
    expect(within(section).getByRole('link', { name: 'Ver documentos' })).toHaveAttribute('href', '/patients/p2/documents')
    expect(within(section).getByRole('link', { name: 'Novo documento' })).toHaveAttribute('href', '/patients/p2/documents/new')
  })

  it.each([
    ['going on', NEW_CARE, 'Em acompanhamento'],
    ['closed', closedCare(), 'Encerrado em 30/12/2026'],
    ['made inactive without a closing', { ...NEW_CARE, active: false }, 'Inativo'],
  ])('SPEC-025 · AC-21 · says how the care %s stands and leads to it, without changing the status itself', async (_, care, status) => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue({ ...child, active: care.active })
    vi.mocked(careApi.get).mockResolvedValue(care)

    // Act
    renderRecord()

    // Assert
    const section = await screen.findByRole('region', { name: 'Acompanhamento' })
    expect(await within(section).findByText(status)).toBeInTheDocument()
    expect(within(section).getByRole('link', { name: 'Ver acompanhamento' })).toHaveAttribute('href', '/patients/p2/care')
    expect(screen.queryByRole('button', { name: /inativo|Reativar/i })).not.toBeInTheDocument()
  })

  it('AC-14 · says the patient was not found, with the way back', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockRejectedValue(
      new ApiRequestError(404, PATIENT_MESSAGES.notFound, { message: PATIENT_MESSAGES.notFound }),
    )

    // Act
    renderRecord('/patients/outro')

    // Assert
    expect(await screen.findByText(PATIENT_MESSAGES.notFound)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar para pacientes' })).toHaveAttribute('href', '/patients')
  })
})
