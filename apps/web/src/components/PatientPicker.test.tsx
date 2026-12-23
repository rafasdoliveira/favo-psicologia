import { AUTH_MESSAGES } from '@favo/shared'
import type { PatientList } from '@favo/shared'
import { screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePatientOptions } from '@/hooks/queries/usePatients'
import { patientsApi } from '@/lib/api'
import { adultSummary, child, childSummary, page } from '@/pages/patients/fixtures'
import { renderAt } from '@/test/render'
import { PatientFilter, PatientPicker } from './PatientPicker'

const onChange = vi.fn<(patientId: string | null) => void>()

function Picker() {
  return <PatientPicker id="patient" status="active" patients={usePatientOptions('active')} value="" onChange={onChange} />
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

  it.each([2, 150])('#161 · with %i patients, the full name finds who is shown by the social name, once', async (total) => {
    // Arrange
    const carla = { ...adultSummary, name: 'Carla Dias', socialName: 'Caju', displayName: 'Caju' }
    vi.spyOn(patientsApi, 'list').mockImplementation(async (query) => (query.search ? page([carla]) : page([carla, childSummary], total)))
    const user = await open()
    await screen.findByRole('option', { name: 'Caju' })

    // Act
    await user.keyboard('dias car')

    // Assert
    await waitFor(() => expect(screen.queryByText('Carregando...')).not.toBeInTheDocument())
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Caju'])
  })

  it('#126 · says when no patient has what was typed', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockResolvedValue(page([adultSummary, childSummary]))
    const user = await open()
    await screen.findByRole('option', { name: adultSummary.displayName })

    // Act
    await user.keyboard('xyz')

    // Assert
    expect(screen.getByText('Nenhum paciente encontrado.')).toBeInTheDocument()
    expect(patientsApi.list).toHaveBeenCalledTimes(1)
  })

  describe('with more patients than the first 100', () => {
    const FAR = { ...childSummary, id: 'p150', displayName: 'Zilda Exemplo' }

    /** The first page has only Maria; Zilda comes from the search. */
    function manyPatients(search: () => Promise<PatientList> = async () => page([FAR])) {
      return vi.spyOn(patientsApi, 'list').mockImplementation((query) => (query.search ? search() : Promise.resolve(page([adultSummary], 150))))
    }

    function Chooser({ status }: Readonly<{ status: 'active' | 'all' }>) {
      const [value, setValue] = useState('')
      const choose = (id: string | null) => {
        onChange(id)
        setValue(id ?? '')
      }
      const patients = usePatientOptions(status)
      if (status === 'all') return <PatientFilter patients={patients} patientId={value || null} onChange={choose} />
      return <PatientPicker id="patient" status="active" patients={patients} value={value} onChange={choose} />
    }

    it.each(['active', 'all'] as const)('#40 · finds one of the others in the API and shows the name (%s)', async (status) => {
      // Arrange
      const list = manyPatients()
      const get = vi.spyOn(patientsApi, 'get')
      const user = await open(<Chooser status={status} />)
      await screen.findByRole('option', { name: adultSummary.displayName })
      await user.keyboard('zil')
      await screen.findByRole('option', { name: 'Zilda Exemplo' })

      // Act
      await user.keyboard('{Enter}')

      // Assert
      expect(onChange.mock.calls).toEqual([['p150']])
      expect(screen.getByRole('combobox')).toHaveTextContent('Zilda Exemplo')
      expect(get).not.toHaveBeenCalled()
      expect(list.mock.calls.map(([query]) => query)).toEqual([
        { search: '', status, page: 1, size: 100 },
        { search: 'zil', status, page: 1, size: 100 },
      ])
    })

    it('#40 · says that there are others to search for', async () => {
      // Arrange
      manyPatients()

      // Act
      await open()

      // Assert
      expect(await screen.findByText('Mostrando os 1 primeiros. Busque pelo nome para encontrar os outros.')).toBeInTheDocument()
    })

    it('#40 · Enter chooses nobody while the search loads', async () => {
      // Arrange
      const list = manyPatients(() => new Promise(() => {}))
      const user = await open()
      await screen.findByRole('option', { name: adultSummary.displayName })
      await user.keyboard('zil')
      await waitFor(() => expect(list).toHaveBeenCalledTimes(2))

      // Act
      await user.keyboard('{Enter}')

      // Assert
      expect(screen.getByText('Carregando...')).toBeInTheDocument()
      expect(screen.queryByRole('option')).not.toBeInTheDocument()
      expect(onChange).not.toHaveBeenCalled()
    })

    it('#40 · Enter right after one more letter does not choose who the search before had found', async () => {
      // Arrange
      manyPatients()
      const user = await open()
      await screen.findByRole('option', { name: adultSummary.displayName })
      await user.keyboard('zil')
      await screen.findByRole('option', { name: 'Zilda Exemplo' })

      // Act
      await user.keyboard('x{Enter}')

      // Assert
      expect(onChange).not.toHaveBeenCalled()
    })

    it('#40 · the first ones are still found by words in any order, before the API answers', async () => {
      // Arrange
      manyPatients(() => new Promise(() => {}))
      const user = await open()
      await screen.findByRole('option', { name: 'Maria Oliveira' })

      // Act
      await user.keyboard('oliv mar{Enter}')

      // Assert
      expect(onChange.mock.calls).toEqual([[adultSummary.id]])
    })

    it('#40 · a search that failed can be tried again', async () => {
      // Arrange
      let failed = false
      manyPatients(async () => {
        if (failed) return page([FAR])
        failed = true
        throw new Error('offline')
      })
      const user = await open()
      await screen.findByRole('option', { name: adultSummary.displayName })
      await user.keyboard('zil')
      await screen.findByRole('button', { name: 'Tentar novamente' })

      // Act
      await user.keyboard('{Tab}{Enter}')

      // Assert
      expect(await screen.findByRole('option', { name: 'Zilda Exemplo' })).toBeInTheDocument()
      expect(screen.getByPlaceholderText('Buscar paciente')).toHaveFocus()
    })

    it.each([
      ['nobody was found', () => Promise.resolve(page([])), 'Nenhum paciente encontrado.'],
      ['there are more than the ones shown', () => Promise.resolve(page([FAR], 101)), 'Há mais pacientes com esse nome. Digite mais para encontrar os outros.'],
      ['one was found', () => Promise.resolve(page([FAR])), '1 paciente encontrado.'],
      ['the search failed', () => Promise.reject(new Error('offline')), AUTH_MESSAGES.unexpected],
    ])('#40 · says that %s', async (_, answer, message) => {
      // Arrange
      manyPatients(answer)
      const user = await open()
      await screen.findByRole('option', { name: adultSummary.displayName })

      // Act
      await user.keyboard('xyz')

      // Assert
      expect(await screen.findByText(message)).toBeInTheDocument()
    })

    it('#40 · the filter of the address shows the name of one of the others', async () => {
      // Arrange
      manyPatients()
      vi.spyOn(patientsApi, 'get').mockResolvedValue({ ...child, id: FAR.id, displayName: FAR.displayName })
      const OfAddress = () => <PatientFilter patients={usePatientOptions('all')} patientId={FAR.id} onChange={onChange} />

      // Act
      renderAt('/', '/', <OfAddress />)

      // Assert
      await waitFor(() => expect(screen.getByRole('combobox')).toHaveTextContent('Zilda Exemplo'))
    })
  })
})
