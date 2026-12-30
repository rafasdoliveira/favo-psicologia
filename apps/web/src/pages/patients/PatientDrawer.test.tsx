import { AUTH_MESSAGES, PATIENT_MESSAGES } from '@favo/shared'
import { onlineManager } from '@tanstack/react-query'
import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { patientKeys } from '@/hooks/queryKeys'
import { ApiRequestError, patientsApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { child } from './fixtures'
import { PatientDrawer } from './PatientDrawer'

function renderNew() {
  return renderAt('/patients/new', '/patients/new', <PatientDrawer />)
}

type User = ReturnType<typeof renderNew>['user']

async function fillAdult(user: User) {
  await user.type(screen.getByLabelText('Nome completo'), 'Maria Oliveira')
  await user.type(screen.getByLabelText('Data de nascimento'), '20/05/1991')
  await user.type(screen.getByLabelText('Telefone'), '(11) 91234-5678')
}

async function addGuardian(user: User, [name, relationship, phone]: string[]) {
  await user.click(screen.getByRole('button', { name: 'Adicionar responsável' }))
  const groups = screen.getAllByRole('group', { name: /Responsável \d/ })
  const guardian = groups[groups.length - 1]
  if (name) await user.type(within(guardian).getByLabelText('Nome'), name)
  await user.type(within(guardian).getByLabelText('Parentesco'), relationship)
  await user.type(within(guardian).getByLabelText('Telefone'), phone)
}

function save(user: User) {
  return user.click(screen.getByRole('button', { name: 'Salvar' }))
}

describe('PatientDrawer', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-14T15:00:00Z'), shouldAdvanceTime: true })
  })

  afterEach(() => {
    onlineManager.setOnline(true)
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('AC-1 · registers an adult and opens the record', async () => {
    // Arrange
    const create = vi.spyOn(patientsApi, 'create').mockResolvedValue({ id: 'p1' })
    const { user } = renderNew()
    await fillAdult(user)

    // Act
    await save(user)

    // Assert
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Maria Oliveira', birthDate: '1991-05-20', phone: '11912345678', guardians: [] }),
    )
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/patients/p1'))
    expect(await findToast(PATIENT_MESSAGES.created)).toBeInTheDocument()
  })

  it('AC-2 · sends the guardians in the order typed', async () => {
    // Arrange
    const create = vi.spyOn(patientsApi, 'create').mockResolvedValue({ id: 'p2' })
    const { user } = renderNew()
    await user.type(screen.getByLabelText('Nome completo'), 'Lucas Lima')
    await user.type(screen.getByLabelText('Data de nascimento'), '10/03/2017')
    await addGuardian(user, ['Paula Lima', 'Mãe', '1134567890'])
    await addGuardian(user, ['Carlos Lima', 'Pai', '21987654321'])

    // Act
    await save(user)

    // Assert
    expect(create.mock.calls[0][0].guardians).toEqual([
      { name: 'Paula Lima', relationship: 'Mãe', phone: '1134567890', email: null },
      { name: 'Carlos Lima', relationship: 'Pai', phone: '21987654321', email: null },
    ])
  })

  it('#88 · shows the phones and the CPF with their symbols while typing', async () => {
    // Arrange
    const { user } = renderNew()
    await user.type(screen.getByLabelText('Telefone'), '11912345678')
    await user.type(screen.getByLabelText('CPF'), '52998224725')

    // Act
    await addGuardian(user, ['Paula Lima', 'Mãe', '1134567890'])

    // Assert
    expect(screen.getAllByLabelText('Telefone').map((field) => (field as HTMLInputElement).value)).toEqual(['(11) 91234-5678', '(11) 3456-7890'])
    expect(screen.getByLabelText('CPF')).toHaveValue('529.982.247-25')
  })

  it('AC-10 · shows the message under each invalid field, keeps what was typed and sends nothing', async () => {
    // Arrange
    const create = vi.spyOn(patientsApi, 'create')
    const { user } = renderNew()
    await user.type(screen.getByLabelText('Nome completo'), 'Al')
    await user.type(screen.getByLabelText('Data de nascimento'), '20/05/1991')
    await user.type(screen.getByLabelText('CPF'), '123.456.789-00')

    // Act
    await save(user)

    // Assert
    expect(screen.getByLabelText('Nome completo')).toHaveAccessibleDescription(PATIENT_MESSAGES.name)
    expect(screen.getByLabelText('Telefone')).toHaveAccessibleDescription(PATIENT_MESSAGES.phone)
    expect(screen.getByLabelText('CPF')).toHaveAccessibleDescription(PATIENT_MESSAGES.cpf)
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Al')
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
    expect(create).not.toHaveBeenCalled()
  })

  it('AC-10 · shows under the field the message the API answered with 400', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'create').mockRejectedValue(
      new ApiRequestError(400, AUTH_MESSAGES.invalidData, {
        message: AUTH_MESSAGES.invalidData,
        fields: { phone: PATIENT_MESSAGES.phone },
      }),
    )
    const { user } = renderNew()
    await fillAdult(user)

    // Act
    await save(user)

    // Assert
    expect(await screen.findByLabelText('Telefone')).toHaveAccessibleDescription(PATIENT_MESSAGES.phone)
  })

  it('AC-10 · shows under the guardian\'s field the message the API answered for it', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'create').mockRejectedValue(
      new ApiRequestError(400, AUTH_MESSAGES.invalidData, {
        message: AUTH_MESSAGES.invalidData,
        fields: { 'guardians.0.phone': PATIENT_MESSAGES.phone },
      }),
    )
    const { user } = renderNew()
    await fillAdult(user)
    await addGuardian(user, ['Paula Lima', 'Mãe', '1134567890'])

    // Act
    await save(user)

    // Assert
    const guardian = await screen.findByRole('group', { name: 'Responsável 1' })
    expect(within(guardian).getByLabelText('Telefone')).toHaveAccessibleDescription(PATIENT_MESSAGES.phone)
  })

  it('AC-10 · removing a guardian takes away the messages shown for the guardians', async () => {
    // Arrange
    const { user } = renderNew()
    await fillAdult(user)
    await addGuardian(user, ['', 'Mãe', '1134567890'])
    await addGuardian(user, ['Carlos Lima', 'Pai', '21987654321'])
    await save(user)
    const first = screen.getByRole('group', { name: 'Responsável 1' })

    // Act
    await user.click(within(first).getByRole('button', { name: 'Remover responsável 1' }))

    // Assert
    const remaining = screen.getByRole('group', { name: 'Responsável 1' })
    expect(within(remaining).getByLabelText('Nome')).not.toHaveAccessibleDescription(PATIENT_MESSAGES.guardianName)
  })

  it('AC-11 · asks for a guardian above the guardians of an underage patient', async () => {
    // Arrange
    const create = vi.spyOn(patientsApi, 'create')
    const { user } = renderNew()
    await user.type(screen.getByLabelText('Nome completo'), 'Lucas Lima')
    await user.type(screen.getByLabelText('Data de nascimento'), '10/03/2017')

    // Act
    await save(user)

    // Assert
    const guardians = screen.getByRole('region', { name: 'Responsáveis' })
    expect(within(guardians).getByText(PATIENT_MESSAGES.guardianRequired)).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
  })

  it('AC-12 · shows under the CPF that it is already used', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'create').mockRejectedValue(
      new ApiRequestError(409, PATIENT_MESSAGES.cpfTaken, {
        message: PATIENT_MESSAGES.cpfTaken,
        fields: { cpf: PATIENT_MESSAGES.cpfTaken },
      }),
    )
    const { user } = renderNew()
    await fillAdult(user)
    await user.type(screen.getByLabelText('CPF'), '529.982.247-25')

    // Act
    await save(user)

    // Assert
    expect(await screen.findByLabelText('CPF')).toHaveAccessibleDescription(PATIENT_MESSAGES.cpfTaken)
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
  })

  it.each([
    ['the API fails', new ApiRequestError(500, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected })],
    ['the network fails', new ApiRequestError(0, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected })],
  ])('AC-21 · when %s, says something went wrong and keeps what was typed', async (_case, failure) => {
    // Arrange
    vi.spyOn(patientsApi, 'create').mockRejectedValue(failure)
    const { user } = renderNew()
    await fillAdult(user)

    // Act
    await save(user)

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Maria Oliveira')
  })

  it('#64 · without a connection, the save fails at once and keeps what was typed', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'create').mockRejectedValue(new ApiRequestError(0, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected }))
    const { user } = renderNew()
    await fillAdult(user)
    onlineManager.setOnline(false)

    // Act
    await save(user)

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Maria Oliveira')
  })

  it('#64 · a failure to read the patient again keeps what is being typed', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    const { user, queryClient } = renderAt('/patients/p2/edit', '/patients/:id/edit', <PatientDrawer />)
    await user.type(await screen.findByLabelText('Nome completo'), ' Souza')
    vi.mocked(patientsApi.get).mockRejectedValue(new ApiRequestError(0, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected }))

    // Act
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: patientKeys.all })
      await vi.advanceTimersByTimeAsync(100)
    })

    // Assert
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Lucas Lima Souza')
  })

  it('AC-6 · edits a patient with the data already filled in and opens the record', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    const update = vi.spyOn(patientsApi, 'update').mockResolvedValue({ ...child, name: 'Lucas Lima Souza' })
    const { user } = renderAt('/patients/p2/edit', '/patients/:id/edit', <PatientDrawer />)
    const name = await screen.findByDisplayValue('Lucas Lima')
    await user.clear(name)
    await user.type(name, 'Lucas Lima Souza')

    // Act
    await save(user)

    // Assert
    expect(update).toHaveBeenCalledWith('p2', expect.objectContaining({ name: 'Lucas Lima Souza', guardians: expect.any(Array) }))
    expect(update.mock.calls[0][1].guardians).toHaveLength(2)
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/patients/p2/registration'))
    expect(await findToast(PATIENT_MESSAGES.updated)).toBeInTheDocument()
  })

  describe('SPEC-031 · reminders', () => {
    const LABEL = 'Aceita receber lembretes por e-mail'
    const openEdit = async (remindersAcceptedAt: string | null) => {
      vi.spyOn(patientsApi, 'get').mockResolvedValue({ ...child, remindersAcceptedAt })
      const view = renderAt('/patients/p2/edit', '/patients/:id/edit', <PatientDrawer />)
      await screen.findByLabelText(LABEL)
      return view
    }

    it('AC-2 · a new patient has not accepted, until it is checked', async () => {
      // Arrange
      const create = vi.spyOn(patientsApi, 'create').mockResolvedValue({ id: 'p1' })
      const { user } = renderNew()
      await fillAdult(user)
      await user.type(screen.getByLabelText('E-mail'), 'maria@exemplo.com')
      await user.click(screen.getByRole('checkbox', { name: LABEL, checked: false }))

      // Act
      await save(user)

      // Assert
      await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({ acceptsReminders: true })))
    })

    it('AC-3 · without the e-mail of who would receive, says so and saves nothing', async () => {
      // Arrange
      const create = vi.spyOn(patientsApi, 'create')
      const { user } = renderNew()
      await fillAdult(user)
      await user.click(screen.getByLabelText(LABEL))

      // Act
      await save(user)

      // Assert
      expect(screen.getByLabelText(LABEL)).toHaveAccessibleDescription(PATIENT_MESSAGES.remindersEmail)
      expect(create).not.toHaveBeenCalled()
    })

    it('AC-4 · saved without touching it, the choice is not sent', async () => {
      // Arrange
      const update = vi.spyOn(patientsApi, 'update').mockResolvedValue(child)
      const { user } = await openEdit('2026-03-09T12:00:00.000Z')

      // Act
      await save(user)

      // Assert
      await waitFor(() => expect(update).toHaveBeenCalled())
      expect(update.mock.calls[0][1]).not.toHaveProperty('acceptsReminders')
    })

    it('AC-3 · taking away the e-mail of who had accepted says so and saves nothing', async () => {
      // Arrange
      const update = vi.spyOn(patientsApi, 'update')
      const { user } = await openEdit('2026-03-09T12:00:00.000Z')
      for (const field of screen.getAllByLabelText('E-mail')) await user.clear(field)

      // Act
      await save(user)

      // Assert
      expect(screen.getByLabelText(LABEL)).toHaveAccessibleDescription(PATIENT_MESSAGES.remindersEmail)
      expect(update).not.toHaveBeenCalled()
    })

    it('AC-2 · taking it away is sent', async () => {
      // Arrange
      const update = vi.spyOn(patientsApi, 'update').mockResolvedValue(child)
      const { user } = await openEdit('2026-03-09T12:00:00.000Z')
      await user.click(screen.getByRole('checkbox', { name: LABEL, checked: true }))

      // Act
      await save(user)

      // Assert
      await waitFor(() => expect(update).toHaveBeenCalledWith('p2', expect.objectContaining({ acceptsReminders: false })))
    })
  })
})
