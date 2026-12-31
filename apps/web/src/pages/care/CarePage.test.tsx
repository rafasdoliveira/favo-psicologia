import { AUTH_MESSAGES, CARE_MESSAGES } from '@favo/shared'
import type { Care } from '@favo/shared'
import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anamnesesApi, ApiRequestError, careApi, patientsApi } from '@/lib/api'
import { adult } from '@/pages/patients/fixtures'
import { finished, NOT_STARTED } from '@/pages/records/fixtures'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { CarePage } from './CarePage'
import { closedCare, contract, goals, GOING_ON, NEW_CARE, NOW } from './fixtures'

const open = () => renderAt('/patients/p1/care', '/patients/:id/care', <CarePage />)
const region = (name: string) => screen.findByRole('region', { name })
const linksOf = (element: HTMLElement) =>
  within(element)
    .queryAllByRole('link')
    .map((link) => [link.textContent, link.getAttribute('href')])

describe('SPEC-025 · CarePage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    vi.spyOn(patientsApi, 'get').mockResolvedValue(adult)
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })
  const withCare = (care: Care) => vi.spyOn(careApi, 'get').mockResolvedValue(care)

  it('AC-1 · a new patient has the three steps to start with', async () => {
    // Arrange
    withCare(NEW_CARE)

    // Act
    open()

    // Assert
    expect(linksOf(await region('Para começar'))).toEqual([
      ['Registrar contrato', '/patients/p1/care/contract'],
      ['Definir objetivos', '/patients/p1/care/goals'],
      ['Iniciar anamnese', '/patients/p1/anamnesis'],
    ])
    expect(screen.getByText('0 de 3 feitos')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Encerrar acompanhamento' })).toHaveAttribute('href', '/patients/p1/care/closing')
  })

  it('AC-2, AC-3 · says what was already done of the steps', async () => {
    // Arrange
    withCare({
      ...NEW_CARE,
      contracts: [contract({ date: '2026-12-30' })],
      goals: [goals({ reviewOn: '2027-06-30', savedAt: '2026-12-30T13:00:00.000Z' })],
    })

    // Act
    open()

    // Assert
    const steps = await region('Para começar')
    expect(steps).toHaveTextContent('Escrito, 30/12/2026. R$ 180,00 por sessão, semanal.')
    expect(steps).toHaveTextContent('Definidos em 30/12/2026. Rever em 30/06/2027.')
    expect(within(steps).getByText('Registrado')).toBeInTheDocument()
    expect(screen.getByText('2 de 3 feitos')).toBeInTheDocument()
  })

  it('AC-5 · with the three steps done, gives place to the history', async () => {
    // Arrange
    vi.mocked(anamnesesApi.get).mockResolvedValue(finished())
    withCare({ ...NEW_CARE, contracts: [contract()], goals: [goals()] })

    // Act
    open()

    // Assert
    expect(await region('História do acompanhamento')).toBeInTheDocument()
    expect(screen.queryByText('Para começar')).not.toBeInTheDocument()
  })

  it('AC-5, AC-6, AC-11, AC-16 · lists by date what happened', async () => {
    // Arrange
    withCare({
      ...GOING_ON,
      contracts: [contract(), contract({ version: 2, fee: '200.00', savedAt: '2026-10-01T13:00:00.000Z' })],
      missed: [
        { appointmentId: 's1', start: '2026-05-04T12:00:00.000Z', notified: true, charged: false },
        { appointmentId: 's2', start: '2026-12-14T12:00:00.000Z', notified: false, charged: true },
      ],
      referrals: [
        { id: 'r1', area: 'psychiatry', date: '2026-11-10', professional: null, reason: 'Avaliar o sono.', continues: false, savedAt: '2026-12-01T12:00:00.000Z' },
      ],
    })

    // Act
    open()

    // Assert
    const items = within(await region('História do acompanhamento')).getAllByRole('listitem')
    expect(items.map((item) => item.querySelector('h3, p')?.textContent)).toEqual([
      'Primeiro atendimento',
      'Contrato registrado',
      'Objetivos definidos',
      'Falta com aviso',
      'Objetivos revistos',
      'Contrato revisto',
      'Encaminhamento para psiquiatria',
      'Falta sem aviso',
      'Em acompanhamento',
    ])
    expect(items[3]).toHaveTextContent('04/05/2026Sessão não cobrada.')
    expect(items[5]).toHaveTextContent('01/10/2026Escrito. Sessões semanais e presenciais, R$ 200,00.')
    expect(items[6]).toHaveTextContent('Avaliar o sono. Sem continuidade do acompanhamento comigo.')
    expect(items[7]).toHaveTextContent('Sessão cobrada.')
  })

  it('AC-6 · opens the whole earlier version', async () => {
    // Arrange
    withCare(GOING_ON)
    const { user } = open()
    const first = within(await region('História do acompanhamento')).getAllByRole('listitem')[2]

    // Act
    await user.click(within(first).getByText('Ver versão completa'))

    // Assert
    expect(within(first).getByRole('group')).toHaveAttribute('open')
    expect(within(first).getByText('Demanda').nextElementSibling).toHaveTextContent('Medo de dirigir.')
  })

  it('AC-5 · shows beside it the goals and the contract in force', async () => {
    // Arrange
    withCare(GOING_ON)

    // Act
    open()

    // Assert
    const current = await region('Objetivos atuais')
    expect(current).toHaveTextContent('Dirigir na estrada.Rever em 09/03/2027.')
    expect(linksOf(current)).toEqual([['Rever objetivos', '/patients/p1/care/goals']])
    const agreed = await region('Contrato')
    expect(agreed).toHaveTextContent('R$ 180,00 por sessãoSemanal. Falta sem aviso é cobrada.')
    expect(linksOf(agreed)).toEqual([['Ver contrato', '/patients/p1/care/contract']])
  })

  it('AC-5 · without a contract or goals, offers to record them', async () => {
    // Arrange
    withCare({ ...NEW_CARE, firstSession: '2026-03-09T12:00:00.000Z' })

    // Act
    open()

    // Assert
    expect(linksOf(await region('Objetivos atuais'))).toEqual([['Definir objetivos', '/patients/p1/care/goals']])
    expect(linksOf(await region('Contrato'))).toEqual([['Registrar contrato', '/patients/p1/care/contract']])
  })

  it('AC-9 · leads to the most recent session without a note', async () => {
    // Arrange
    withCare({ ...GOING_ON, withoutNote: { total: 3, latest: { appointmentId: 's7', start: '2026-12-14T12:00:00.000Z' } } })

    // Act
    open()

    // Assert
    const unrecorded = await region('Sem registro')
    expect(unrecorded).toHaveTextContent('3 atendimentos')
    expect(linksOf(unrecorded)).toEqual([['Ver 14 de dezembro', '/schedule/s7']])
    expect(screen.queryByRole('region', { name: 'Presença' })).not.toBeInTheDocument()
  })

  it.each([
    [0, 'Nenhuma falta'],
    [1, '1 falta'],
    [2, '2 faltas'],
  ])('AC-9 · with %i missed sessions says "%s"', async (count, text) => {
    // Arrange
    withCare({
      ...GOING_ON,
      missed: Array.from({ length: count }, (_, index) => ({ appointmentId: `s${index}`, start: '2026-05-04T12:00:00.000Z', notified: true, charged: null })),
    })

    // Act
    open()

    // Assert
    expect(within(await region('Presença')).getByText(text)).toBeInTheDocument()
  })

  it('AC-19 · a closed care says so and only offers to resume', async () => {
    // Arrange
    withCare(closedCare())

    // Act
    open()

    // Assert
    const history = await region('História do acompanhamento')
    expect(within(history).getAllByRole('listitem').pop()).toHaveTextContent('Acompanhamento encerrado30/12/2026Objetivos alcançados. Dirige sozinha.')
    expect(await region('Situação')).toHaveTextContent('Encerrado em 30/12/2026Saiu da lista de pacientes ativos. O prontuário continua guardado.')
    expect(await region('Pendente de pagamento')).toHaveTextContent('R$ 360,002 atendimentos')
    expect(await region('Presença')).toHaveTextContent('1 falta')
    expect(screen.getByRole('button', { name: 'Retomar acompanhamento' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Registrar|Rever|Encerrar/ })).not.toBeInTheDocument()
  })

  it('AC-20 · resumes, keeping the closing in the history', async () => {
    // Arrange
    const closed = closedCare()
    const resumed = { ...closed, active: true, closings: [{ ...closed.closings[0], resumedAt: '2026-12-30T14:30:00.000Z' }] }
    const get = withCare(closed)
    const resume = vi.spyOn(careApi, 'resume').mockResolvedValue(resumed)
    const { user } = open()
    const button = await screen.findByRole('button', { name: 'Retomar acompanhamento' })
    get.mockResolvedValue(resumed)

    // Act
    await user.click(button)

    // Assert
    expect(await findToast(CARE_MESSAGES.resumed)).toBeInTheDocument()
    expect(resume).toHaveBeenCalledWith('p1')
    const titles = within(await region('História do acompanhamento')).getAllByRole('heading', { level: 3 })
    expect(titles.slice(-2).map(({ textContent }) => textContent)).toEqual(['Acompanhamento encerrado', 'Acompanhamento retomado'])
    expect(screen.getByRole('link', { name: 'Encerrar acompanhamento' })).toBeInTheDocument()
  })

  it('AC-20 · offers to resume a patient made inactive without a closing', async () => {
    // Arrange
    withCare({ ...NEW_CARE, active: false })

    // Act
    open()

    // Assert
    expect(await screen.findByRole('button', { name: 'Retomar acompanhamento' })).toBeInTheDocument()
    expect(await region('Situação')).toHaveTextContent('Inativo')
  })

  it('AC-26 · says it did not load, and tries again', async () => {
    // Arrange
    const get = vi.spyOn(careApi, 'get').mockRejectedValue(new ApiRequestError(500, 'Internal', { message: 'Internal' }))
    const { user } = open()
    const retry = await screen.findByRole('button', { name: 'Tentar novamente' })
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
    get.mockResolvedValue(GOING_ON)

    // Act
    await user.click(retry)

    // Assert
    expect(await region('Objetivos atuais')).toBeInTheDocument()
  })

  it('AC-23 · says why a colleague cannot read it', async () => {
    // Arrange
    vi.spyOn(careApi, 'get').mockRejectedValue(new ApiRequestError(403, CARE_MESSAGES.notYours, { message: CARE_MESSAGES.notYours }))

    // Act
    open()

    // Assert
    expect(await screen.findByText(CARE_MESSAGES.notYours)).toBeInTheDocument()
  })
})
