import { AUTH_MESSAGES } from '@favo/shared'
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePatientOptions } from '@/hooks/queries/usePatients'
import { patientsApi } from '@/lib/api'
import { adultSummary, childSummary, page } from '@/pages/patients/fixtures'
import { renderAt } from '@/test/render'
import { PatientFilter, PatientPicker } from './PatientPicker'

const onChange = vi.fn<(patientId: string | null) => void>()

function Picker() {
  return <PatientPicker id="patient" patients={usePatientOptions('active')} value="" onChange={onChange} />
}

function Filter() {
  return <PatientFilter patients={usePatientOptions('all')} patientId={null} onChange={onChange} />
}

async function open(component = <Picker />) {
  const { user } = renderAt('/', '/', component)
  await user.click(screen.getByRole('combobox'))
  return user
}

describe('PatientPicker', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    onChange.mockReset()
  })

  it('#126 · finds and chooses a patient by part of the name', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockResolvedValue(page([adultSummary, childSummary]))
    const user = await open()
    await screen.findByRole('option', { name: adultSummary.displayName })

    // Act
    await user.keyboard('oliv{Enter}')

    // Assert
    expect(onChange.mock.calls).toEqual([[adultSummary.id]])
  })

  it.each([
    ['that they are loading', () => new Promise<never>(() => {}), 'Carregando...'],
    ['that they did not load', () => Promise.reject(new Error('offline')), AUTH_MESSAGES.unexpected],
    ['that there is none to choose', () => Promise.resolve(page([])), 'Nenhum paciente ativo. Cadastre em Pacientes.'],
  ])('#126 · says %s', async (_, answer, message) => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockImplementation(answer)

    // Act
    await open()

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('#126 · the filter says that the patients are loading beside "Todos os pacientes"', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockReturnValue(new Promise(() => {}))

    // Act
    await open(<Filter />)

    // Assert
    expect(screen.getByRole('option', { name: 'Todos os pacientes' })).toBeInTheDocument()
    expect(screen.getByText('Carregando...')).toBeInTheDocument()
  })

  it.each([
    [2, 'Nenhum paciente encontrado.'],
    [101, 'Nenhum paciente encontrado entre os 2 primeiros.'],
  ])('#126 · with %i patients, does not say more than it knows about one not found', async (total, message) => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockResolvedValue({ ...page([adultSummary, childSummary]), total })
    const user = await open()
    await screen.findByRole('option', { name: adultSummary.displayName })

    // Act
    await user.keyboard('xyz')

    // Assert
    expect(screen.getByText(message)).toBeInTheDocument()
  })
})
