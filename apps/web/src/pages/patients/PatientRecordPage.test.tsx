import { PATIENT_MESSAGES } from '@favo/shared'
import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anamnesesApi, ApiRequestError, billingApi, patientsApi, progressNotesApi } from '@/lib/api'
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
    vi.spyOn(progressNotesApi, 'list').mockResolvedValue(progressNoteList())
    vi.spyOn(billingApi, 'summary').mockResolvedValue(NO_TOTALS)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('AC-1 · shows the message left by the registration', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)

    // Act
    renderRecord({ pathname: '/patients/p2', state: { notice: PATIENT_MESSAGES.created } })

    // Assert
    expect(await screen.findByText(PATIENT_MESSAGES.created)).toBeInTheDocument()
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

  it('AC-6 · shows the message left by the edit', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)

    // Act
    renderRecord({ pathname: '/patients/p2', state: { notice: PATIENT_MESSAGES.updated } })

    // Assert
    expect(await screen.findByText(PATIENT_MESSAGES.updated)).toBeInTheDocument()
  })

  it('AC-7 · asks to confirm, naming the patient', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    const setActive = vi.spyOn(patientsApi, 'setActive')
    const { user } = renderRecord()

    // Act
    await user.click(await screen.findByRole('button', { name: 'Marcar como inativo' }))

    // Assert
    expect(screen.getByRole('alertdialog')).toHaveTextContent(PATIENT_MESSAGES.confirmDeactivate('Lucas Lima'))
    expect(setActive).not.toHaveBeenCalled()
  })

  it('AC-7 · marks the patient as inactive after the confirmation', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    const setActive = vi.spyOn(patientsApi, 'setActive').mockResolvedValue({ ...child, active: false })
    const { user } = renderRecord()
    await user.click(await screen.findByRole('button', { name: 'Marcar como inativo' }))

    // Act
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Marcar como inativo' }))

    // Assert
    expect(setActive).toHaveBeenCalledWith('p2', false)
    expect(await screen.findByText(PATIENT_MESSAGES.deactivated)).toBeInTheDocument()
    expect(screen.getByText('Inativo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reativar' })).toBeInTheDocument()
  })

  it('AC-9 · reactivates an inactive patient', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue({ ...child, active: false })
    const setActive = vi.spyOn(patientsApi, 'setActive').mockResolvedValue(child)
    const { user } = renderRecord()

    // Act
    await user.click(await screen.findByRole('button', { name: 'Reativar' }))

    // Assert
    expect(setActive).toHaveBeenCalledWith('p2', true)
    expect(await screen.findByText(PATIENT_MESSAGES.reactivated)).toBeInTheDocument()
    expect(screen.queryByText('Inativo')).not.toBeInTheDocument()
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
