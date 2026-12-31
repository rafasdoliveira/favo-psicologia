import { useMutation } from '@tanstack/react-query'
import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, homeApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { BUSY, NOTHING, NOW } from './fixtures'
import { HomePage } from './HomePage'

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', name: 'Helena Prado' }, seesPatients: true }) }))

const region = (name: string | RegExp) => screen.findByRole('region', { name })
const linksOf = (element: HTMLElement) =>
  within(element)
    .getAllByRole('link')
    .map((link) => [link.textContent, link.getAttribute('href')])

async function figure(label: string) {
  return (await screen.findByText(label)).nextElementSibling
}

describe('SPEC-021 · HomePage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    vi.spyOn(homeApi, 'get').mockResolvedValue(BUSY)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const open = () => renderAt('/home', '/home', <HomePage />)

  it('AC-1 · greets her by the first name, with the day and the way to a new appointment', async () => {
    // Act
    open()

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Bom dia, Helena' })).toBeInTheDocument()
    expect(screen.getByText('Quarta, 30 de dezembro')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Novo atendimento' })).toHaveAttribute('href', '/schedule/new')
  })

  it('AC-2 · highlights the next session of a child, with the guardian', async () => {
    // Act
    open()

    // Assert
    const next = await region(/atendimento.*(às|hoje)/i)
    expect(next).toHaveTextContent('Seu próximo atendimento, às 14:00Lívia Barreto10 anos. Responsável: Paula Lima, mãe')
    expect(linksOf(next)).toEqual([['Abrir ficha', '/patients/p3']])
  })

  it('AC-2 · says only the age of an adult', async () => {
    // Arrange
    vi.mocked(homeApi.get).mockResolvedValue({ ...BUSY, next: { ...BUSY.next!, age: 46, guardian: null } })

    // Act
    open()

    // Assert
    expect(within(await region(/atendimento.*(às|hoje)/i)).getByText('46 anos')).toBeInTheDocument()
  })

  it('AC-3 · without another session today, leads to the schedule', async () => {
    // Arrange
    vi.mocked(homeApi.get).mockResolvedValue({ ...BUSY, next: null })

    // Act
    open()

    // Assert
    const next = await region(/atendimento.*(às|hoje)/i)
    expect(next).toHaveTextContent('Nenhum outro atendimento hoje.')
    expect(linksOf(next)).toEqual([['Ver agenda', '/schedule']])
  })

  it.each([
    ['AC-4', 'Atendimentos em dezembro', '35', '31 realizados, 4 a realizar'],
    ['AC-5', 'Recebido em dezembro', 'R$ 5.040,00', '27 atendimentos pagos'],
    ['AC-6', 'Pendente', 'R$ 720,00', '4 atendimentos, 3 pacientes'],
    ['AC-7', 'Pacientes ativos', '24', '1 com anamnese incompleta'],
  ])('%s · "%s" shows %s and "%s"', async (_criterion, label, value, detail) => {
    // Act
    open()

    // Assert
    expect(await figure(label)).toHaveTextContent(`${value}${detail}`)
  })

  it('AC-8 · lists the sessions of today, each leading to its page', async () => {
    // Act
    open()

    // Assert
    const today = await region('Hoje')
    expect(within(today).getByText('2 atendimentos')).toBeInTheDocument()
    expect(linksOf(today)).toEqual([
      ['Otávio Lins08:00', '/schedule/s1'],
      ['Lívia Barreto14:00', '/schedule/s3'],
    ])
  })

  it('AC-9 · lists the sessions without a note, each leading to the form with it chosen', async () => {
    // Act
    open()

    // Assert
    const notes = await region('Evoluções a escrever')
    expect(within(notes).getByText('2 sessões sem evolução')).toBeInTheDocument()
    expect(linksOf(notes)).toEqual([
      ['Otávio LinsHoje', '/patients/p1/notes/new?appointmentId=s1'],
      ['João Pedro NunesOntem', '/patients/p9/notes/new?appointmentId=s9'],
    ])
  })

  it('AC-10 · lists who owes, each leading to the page of the patient', async () => {
    // Act
    open()

    // Assert
    const due = await region('A receber')
    expect(within(due).getByText('R$ 720,00 pendentes')).toBeInTheDocument()
    expect(linksOf(due)).toEqual([
      ['Marina DuarteR$ 360,00', '/patients/p5'],
      ['Theo AlbuquerqueR$ 180,00', '/patients/p6'],
      ['Camila ReisR$ 180,00', '/patients/p7'],
    ])
  })

  it('AC-11 · says how many were left out of the lists', async () => {
    // Arrange
    vi.mocked(homeApi.get).mockResolvedValue({ ...BUSY, notes: { ...BUSY.notes, total: 5 }, due: { ...BUSY.due, patients: 4 } })

    // Act
    open()

    // Assert
    expect(within(await region('Evoluções a escrever')).getByText('e mais 3')).toBeInTheDocument()
    expect(within(await region('A receber')).getByText('e mais 1')).toBeInTheDocument()
  })

  it('AC-12 · says that there is nothing in each list', async () => {
    // Arrange
    vi.mocked(homeApi.get).mockResolvedValue(NOTHING)

    // Act
    open()

    // Assert
    expect(await region('Hoje')).toHaveTextContent('Nenhum atendimento hoje.')
    expect(await region('Evoluções a escrever')).toHaveTextContent('Nenhuma evolução a escrever.')
    expect(await region('A receber')).toHaveTextContent('Nenhum pagamento pendente.')
  })

  it('AC-13 · a failure is said, without zeros, and can be tried again', async () => {
    // Arrange
    vi.mocked(homeApi.get).mockRejectedValueOnce(new ApiRequestError(500, 'x', { message: 'x' }))
    const { user } = open()
    expect(await screen.findByText('Algo deu errado. Tente novamente em instantes.')).toBeInTheDocument()
    expect(screen.queryByText('Pendente')).not.toBeInTheDocument()

    // Act
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    // Assert
    expect(await region('Hoje')).toBeInTheDocument()
  })

  it('AC-13 · a failure to load again is said over what is already there', async () => {
    // Arrange
    const { queryClient } = open()
    await region('Hoje')
    vi.mocked(homeApi.get).mockRejectedValue(new ApiRequestError(500, 'x', { message: 'x' }))

    // Act
    await act(() => queryClient.refetchQueries())

    // Assert
    expect(await screen.findByText('Algo deu errado. Tente novamente em instantes.')).toBeInTheDocument()
    expect(await region('Hoje')).toBeInTheDocument()
  })

  it('AC-14 · loads again after anything is saved', async () => {
    // Arrange
    function Save() {
      const save = useMutation({ mutationFn: async () => 'saved' })
      return <button onClick={() => save.mutate()}>Salvar</button>
    }
    const { user } = renderAt(
      '/home',
      '/home',
      <>
        <HomePage />
        <Save />
      </>,
    )
    await region('Hoje')
    vi.mocked(homeApi.get).mockResolvedValue(NOTHING)

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    // Assert
    await waitFor(async () => expect(await region('Hoje')).toHaveTextContent('Nenhum atendimento hoje.'))
  })

  describe('loading by itself', () => {
    beforeEach(() => {
      vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true })
    })

    it('AC-3 · loads again once when the next session starts', async () => {
      // Arrange
      open()
      await region('Hoje')

      // Act
      await act(() => vi.advanceTimersByTimeAsync(3 * 3_600_000 + 60_000))

      // Assert
      expect(homeApi.get).toHaveBeenCalledTimes(2)
    })

    it('ADR-024 · a page left open does not keep the session in use', async () => {
      // Arrange
      vi.mocked(homeApi.get).mockResolvedValue(NOTHING)
      open()
      await region('Hoje')

      // Act
      await act(() => vi.advanceTimersByTimeAsync(12 * 3_600_000))

      // Assert
      expect(homeApi.get).toHaveBeenCalledTimes(1)
    })
  })

  it('AC-22 · a name of 200 characters is cut in the lists and in the highlight', async () => {
    // Arrange
    const name = 'a'.repeat(200)
    vi.mocked(homeApi.get).mockResolvedValue({
      ...BUSY,
      next: { ...BUSY.next!, patientName: name, guardian: { name, relationship: 'Mãe' } },
      today: [{ id: 's1', patientName: name, start: NOW.toISOString() }],
      notes: { total: 1, first: [{ ...BUSY.notes.first[0], patientName: name }] },
      due: { ...BUSY.due, first: [{ patientId: 'p1', patientName: name, amount: '180.00' }] },
    })

    // Act
    open()

    // Assert
    const next = within(await region(/às 14:00/))
    expect(next.getByText(name)).toHaveClass('break-words', 'line-clamp-3')
    expect(next.getByText(/^10 anos/)).toHaveClass('break-words')
    for (const list of ['Hoje', 'Evoluções a escrever', 'A receber']) expect(within(await region(list)).getByText(name)).toHaveClass('min-w-0', 'truncate')
  })

  it('SPEC-025 · AC-22 · lists the goals to review, leading to the care', async () => {
    // Act
    open()

    // Assert
    const list = await region('Objetivos a rever')
    expect(list).toHaveTextContent('1 paciente com objetivos a rever')
    expect(linksOf(list)).toEqual([['Marina Duarte28/12/2026', '/patients/p5/care']])
  })

  it('SPEC-025 · AC-22 · without goals to review, the list is not shown', async () => {
    // Arrange
    vi.mocked(homeApi.get).mockResolvedValue(NOTHING)

    // Act
    open()

    // Assert
    await region('A receber')
    expect(screen.queryByRole('region', { name: 'Objetivos a rever' })).not.toBeInTheDocument()
  })
})
