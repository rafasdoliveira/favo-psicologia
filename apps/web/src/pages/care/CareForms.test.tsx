import { AUTH_MESSAGES, CARE_MESSAGES } from '@favo/shared'
import type { Care } from '@favo/shared'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { ApiRequestError, careApi, patientsApi } from '@/lib/api'
import { DrawerRoutes } from '@/pages/drawers'
import { adult } from '@/pages/patients/fixtures'
import { choose } from '@/test/choose'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { closedCare, contract, goals, GOING_ON, NEW_CARE, NOW } from './fixtures'

type FormName = 'contract' | 'goals' | 'referral' | 'closing'

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const refusal = (status: number, message: string) => new ApiRequestError(status, message, { message })

/** What is behind the drawer reads the patient too. */
function Patient() {
  usePatientQuery('p1')
  return null
}

describe('SPEC-025 · forms of the care', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    vi.spyOn(patientsApi, 'get').mockResolvedValue(adult)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  async function open(form: FormName, submit: string, care: Care = NEW_CARE) {
    vi.spyOn(careApi, 'get').mockResolvedValue(care)
    const { user } = renderAt(`/patients/p1/care/${form}`, '*', <DrawerRoutes />)
    const button = await screen.findByRole('button', { name: submit })
    return { user, save: () => user.click(button) }
  }

  it('AC-2 · saves the first contract with what is usual already filled in', async () => {
    // Arrange
    const saveContract = vi.spyOn(careApi, 'saveContract').mockResolvedValue(contract())
    const { save } = await open('contract', 'Salvar contrato')
    fill('Valor da sessão (R$)', '180')

    // Act
    await save()

    // Assert
    expect(await findToast(CARE_MESSAGES.contractSaved)).toBeInTheDocument()
    expect(saveContract).toHaveBeenCalledWith('p1', {
      version: 0,
      form: 'written',
      date: '2026-12-30',
      fee: '180.00',
      frequency: 'weekly',
      modality: 'in_person',
      missedCharged: true,
      notice: '24 horas antes',
      other: null,
    })
    expect(screen.getByTestId('path')).toHaveTextContent('/patients/p1/care')
  })

  it('AC-4 · shows what is missing under the field and sends nothing', async () => {
    // Arrange
    const saveContract = vi.spyOn(careApi, 'saveContract')
    const { save } = await open('contract', 'Salvar contrato')
    fill('Outros combinados', 'Sessões por vídeo.')

    // Act
    await save()

    // Assert
    expect(screen.getByLabelText('Valor da sessão (R$)')).toHaveAccessibleDescription(/Informe um valor/)
    expect(screen.getByLabelText('Outros combinados')).toHaveValue('Sessões por vídeo.')
    expect(saveContract).not.toHaveBeenCalled()
  })

  it('AC-3 · saves the goals without a date to review', async () => {
    // Arrange
    const saveGoals = vi.spyOn(careApi, 'saveGoals').mockResolvedValue(goals())
    const { save } = await open('goals', 'Salvar objetivos')
    fill('Demanda', 'Medo de dirigir.')
    fill('Objetivos do trabalho', 'Dirigir no bairro.')

    // Act
    await save()

    // Assert
    expect(await findToast(CARE_MESSAGES.goalsSaved)).toBeInTheDocument()
    expect(saveGoals).toHaveBeenCalledWith('p1', { version: 0, demand: 'Medo de dirigir.', goals: 'Dirigir no bairro.', reviewOn: null })
  })

  it('AC-6 · reviews the goals over the current version, which is kept', async () => {
    // Arrange
    const saveGoals = vi.spyOn(careApi, 'saveGoals').mockResolvedValue(goals({ version: 3 }))
    const { save } = await open('goals', 'Salvar nova versão', GOING_ON)
    expect(screen.getByText('A versão de 09/09/2026 continua guardada.')).toBeInTheDocument()
    fill('Objetivos do trabalho', 'Viajar sozinha.')

    // Act
    await save()

    // Assert
    await waitFor(() =>
      expect(saveGoals).toHaveBeenCalledWith('p1', { version: 2, demand: 'Medo de dirigir.', goals: 'Viajar sozinha.', reviewOn: '2027-03-09' }),
    )
  })

  it.each([
    ['AC-7 · nothing changed', refusal(400, CARE_MESSAGES.unchanged), CARE_MESSAGES.unchanged],
    ['AC-8 · saved in another tab', refusal(409, CARE_MESSAGES.outdated), CARE_MESSAGES.outdated],
    ['AC-26 · a failure of the network', refusal(0, AUTH_MESSAGES.unexpected), AUTH_MESSAGES.unexpected],
  ])('%s · says it and keeps what was typed', async (_, error, message) => {
    // Arrange
    vi.spyOn(careApi, 'saveContract').mockRejectedValue(error)
    const { save } = await open('contract', 'Salvar nova versão', GOING_ON)
    fill('Aviso para desmarcar', '48 horas antes')

    // Act
    await save()

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByLabelText('Aviso para desmarcar')).toHaveValue('48 horas antes')
  })

  it('AC-16 · saves a referral, the same one when tried again', async () => {
    // Arrange
    const refer = vi.spyOn(careApi, 'refer').mockRejectedValueOnce(refusal(0, AUTH_MESSAGES.unexpected)).mockResolvedValue({} as never)
    const { user, save } = await open('referral', 'Salvar encaminhamento', GOING_ON)
    await choose(user, 'Para', 'Psiquiatria')
    fill('Motivo', 'Avaliar o sono.')
    await user.click(screen.getByLabelText('O acompanhamento comigo continua'))
    await save()
    await screen.findByRole('alert')

    // Act
    await save()

    // Assert
    expect(await findToast(CARE_MESSAGES.referralSaved)).toBeInTheDocument()
    expect(refer.mock.calls[1]).toEqual(refer.mock.calls[0])
    expect(refer.mock.calls[0][1]).toEqual({
      id: expect.any(String),
      area: 'psychiatry',
      date: '2026-12-30',
      professional: null,
      reason: 'Avaliar o sono.',
      continues: false,
    })
  })

  it('AC-17, AC-18 · closes, saying what is still pending', async () => {
    // Arrange
    const close = vi.spyOn(careApi, 'close').mockResolvedValue(closedCare())
    const { user, save } = await open('closing', 'Encerrar acompanhamento', { ...GOING_ON, due: { amount: '360.00', appointments: 2 } })
    expect(screen.getByText('R$ 360,00 pendentes')).toBeInTheDocument()
    await choose(user, 'Motivo', 'Objetivos alcançados')
    fill('Síntese do encerramento', 'Dirige sozinha.')

    // Act
    await save()

    // Assert
    expect(await findToast(CARE_MESSAGES.closingSaved)).toBeInTheDocument()
    expect(close).toHaveBeenCalledWith('p1', { reason: 'goals_reached', date: '2026-12-30', summary: 'Dirige sozinha.', cancelUpcoming: true })
  })

  it('AC-18 · closed, leaves the form even when the care is read again before the rest', async () => {
    // Arrange
    let readPatients: (patients: never) => void = () => {}
    vi.spyOn(careApi, 'close').mockImplementation(async () => {
      vi.mocked(careApi.get).mockResolvedValue(closedCare())
      vi.mocked(patientsApi.get).mockReturnValue(new Promise((resolve) => (readPatients = resolve)))
      return closedCare()
    })
    vi.spyOn(careApi, 'get').mockResolvedValue(GOING_ON)
    const page = (
      <>
        <Patient />
        <DrawerRoutes />
      </>
    )
    const { user } = renderAt('/patients/p1/care/closing', '*', page)
    const button = await screen.findByRole('button', { name: 'Encerrar acompanhamento' })
    await choose(user, 'Motivo', 'Objetivos alcançados')
    fill('Síntese do encerramento', 'Dirige sozinha.')
    await user.click(button)
    await waitFor(() => expect(careApi.get).toHaveBeenCalledTimes(2))
    expect(screen.queryByText(CARE_MESSAGES.closed)).not.toBeInTheDocument()

    // Act
    await act(async () => readPatients(adult as never))

    // Assert
    expect(await findToast(CARE_MESSAGES.closingSaved)).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/patients\/p1\/care$/)
  })

  it('AC-17, AC-18 · with nothing pending says nothing of it, and asks for the reason and the summary', async () => {
    // Arrange
    const { save } = await open('closing', 'Encerrar acompanhamento', GOING_ON)

    // Act
    await save()

    // Assert
    expect(screen.getByLabelText('Motivo')).toHaveAccessibleDescription(CARE_MESSAGES.choice)
    expect(screen.getByLabelText('Síntese do encerramento')).toHaveAccessibleDescription(CARE_MESSAGES.summary)
    expect(screen.queryByText(/pendentes/)).not.toBeInTheDocument()
  })

  it('AC-19 · a closed care has no form', async () => {
    // Arrange
    vi.spyOn(careApi, 'get').mockResolvedValue(closedCare())

    // Act
    renderAt('/patients/p1/care/goals', '*', <DrawerRoutes />)

    // Assert
    expect(await screen.findByText(CARE_MESSAGES.closed)).toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })

  it('AC-26 · asks before leaving what was typed', async () => {
    // Arrange
    vi.spyOn(careApi, 'get').mockResolvedValue(NEW_CARE)
    const page = (
      <UnsavedChangesProvider>
        <DrawerRoutes />
      </UnsavedChangesProvider>
    )
    const { user } = renderAt('/patients/p1/care/goals', '*', page)
    const cancel = await screen.findByRole('button', { name: 'Cancelar' })
    fill('Demanda', 'Medo de dirigir.')

    // Act
    await user.click(cancel)

    // Assert
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('O que você digitou será perdido.')
    expect(screen.getByTestId('path')).toHaveTextContent('/patients/p1/care/goals')
  })
})
