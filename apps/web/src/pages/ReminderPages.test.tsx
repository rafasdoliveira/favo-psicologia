import { AUTH_MESSAGES, REMINDER_MESSAGES, TOO_MANY_ATTEMPTS } from '@favo/shared'
import type { ReminderLink } from '@favo/shared'
import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi } from '@/lib/api'
import { reminderLinksApi } from '@/lib/schedule-api'
import { renderAt } from '@/test/render'
import { renderApp } from '@/test/render-app'
import { AnswerPage } from './AnswerPage'
import { StopRemindersPage } from './StopRemindersPage'

const LINK: ReminderLink = { start: '2026-12-31T12:00:00.000Z', durationMinutes: 50, professionalName: 'Helena Prado', answer: null }
const INVALID = new ApiRequestError(404, REMINDER_MESSAGES.invalidLink, { message: REMINDER_MESSAGES.invalidLink })
const TOO_MANY = new ApiRequestError(429, TOO_MANY_ATTEMPTS, { message: TOO_MANY_ATTEMPTS })
const OFFLINE = new ApiRequestError(0, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected })

function openAnswer(link: Partial<ReminderLink> = {}) {
  vi.spyOn(reminderLinksApi, 'read').mockResolvedValue({ ...LINK, ...link })
  return renderAt('/answer?token=t1', '/answer', <AnswerPage />)
}

const openStop = () => renderAt('/stop-reminders?token=t1', '/stop-reminders', <StopRemindersPage />)

// SPEC-031 · Remind the patients by e-mail
describe('AnswerPage', () => {
  afterEach(() => vi.restoreAllMocks())

  it('AC-13 · asks if they are coming, and answers nothing by itself', async () => {
    // Arrange
    const answer = vi.spyOn(reminderLinksApi, 'answer')

    // Act
    openAnswer()

    // Assert
    expect(await screen.findByRole('heading', { name: 'Você vem?' })).toBeInTheDocument()
    expect(await screen.findByText('Quinta, 31/12, às 09:00')).toBeInTheDocument()
    expect(screen.getByText('Com Helena Prado, 50 minutos.')).toBeInTheDocument()
    expect(screen.getByText('Sua resposta não cancela o horário. Quem atende recebe o aviso e fala com você.')).toBeInTheDocument()
    expect(answer).not.toHaveBeenCalled()
  })

  it.each([
    ['Confirmo', 'confirmed', 'Horário confirmado', 'Você já pode fechar esta página.'],
    ['Não vou poder ir', 'declined', 'Aviso enviado', 'Quem atende vai falar com você para remarcar. Você já pode fechar esta página.'],
  ] as const)('AC-14 · "%s" sends the answer', async (button, answer, title, text) => {
    // Arrange
    const send = vi.spyOn(reminderLinksApi, 'answer').mockResolvedValue({ ...LINK, answer })
    const { user } = openAnswer()

    // Act
    await user.click(await screen.findByRole('button', { name: button }))

    // Assert
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(send).toHaveBeenCalledWith('t1', answer)
    // The button that had the focus is gone: the result is heard
    expect(screen.getByRole('heading', { name: title })).toHaveFocus()
  })

  it('AC-14 · "Mudar resposta" asks again', async () => {
    // Arrange
    const { user } = openAnswer({ answer: 'declined' })

    // Act
    await user.click(await screen.findByRole('button', { name: 'Mudar resposta' }))

    // Assert
    expect(screen.getByRole('button', { name: 'Confirmo' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Você vem?' })).toHaveFocus()
  })

  it('AC-15 · a link that is no longer valid says so', async () => {
    // Arrange
    vi.spyOn(reminderLinksApi, 'read').mockRejectedValue(INVALID)

    // Act
    renderAt('/answer?token=t1', '/answer', <AnswerPage />)

    // Assert
    expect(await screen.findByText(REMINDER_MESSAGES.invalidLink)).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('AC-20 · too many attempts to open the link say so, with a way to try again', async () => {
    // Arrange
    vi.spyOn(reminderLinksApi, 'read').mockRejectedValueOnce(TOO_MANY).mockResolvedValue(LINK)
    const { user } = renderAt('/answer?token=t1', '/answer', <AnswerPage />)
    await screen.findByText(TOO_MANY_ATTEMPTS)

    // Act
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    // Assert
    expect(await screen.findByRole('button', { name: 'Confirmo' })).toBeInTheDocument()
  })

  it('AC-20 · too many attempts to answer keep the question', async () => {
    // Arrange
    vi.spyOn(reminderLinksApi, 'answer').mockRejectedValue(TOO_MANY)
    const { user } = openAnswer()

    // Act
    await user.click(await screen.findByRole('button', { name: 'Confirmo' }))

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(TOO_MANY_ATTEMPTS)
    expect(screen.getByRole('button', { name: 'Confirmo' })).toBeEnabled()
  })

  it('AC-15 · a session cancelled while the page was open refuses the answer', async () => {
    // Arrange
    vi.spyOn(reminderLinksApi, 'answer').mockRejectedValue(INVALID)
    const { user } = openAnswer()

    // Act
    await user.click(await screen.findByRole('button', { name: 'Confirmo' }))

    // Assert
    expect(await screen.findByText(REMINDER_MESSAGES.invalidLink)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirmo' })).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveFocus()
  })

  it('AC-15 · an address without a token asks nothing of the API', () => {
    // Arrange
    const read = vi.spyOn(reminderLinksApi, 'read')

    // Act
    renderAt('/answer', '/answer', <AnswerPage />)

    // Assert
    expect(screen.getByText(REMINDER_MESSAGES.invalidLink)).toBeInTheDocument()
    expect(read).not.toHaveBeenCalled()
  })

  it('AC-14 · a network failure keeps the question, to answer again', async () => {
    // Arrange
    vi.spyOn(reminderLinksApi, 'answer').mockRejectedValue(OFFLINE)
    const { user } = openAnswer()

    // Act
    await user.click(await screen.findByRole('button', { name: 'Confirmo' }))

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirmo' })).toBeEnabled()
  })

  it('AC-13 · opens without signing in', async () => {
    // Arrange
    vi.spyOn(authApi, 'refresh').mockRejectedValue(new ApiRequestError(401, 'x', { message: 'x' }))
    vi.spyOn(reminderLinksApi, 'read').mockResolvedValue(LINK)

    // Act
    renderApp('/answer?token=t1')

    // Assert
    expect(await screen.findByRole('button', { name: 'Confirmo' })).toBeInTheDocument()
  })
})

describe('StopRemindersPage', () => {
  afterEach(() => vi.restoreAllMocks())

  it('AC-18 · only opening the link stops nothing', async () => {
    // Arrange
    const stop = vi.spyOn(reminderLinksApi, 'stop')

    // Act
    openStop()

    // Assert
    expect(await screen.findByRole('button', { name: 'Cancelar os lembretes' })).toBeInTheDocument()
    expect(stop).not.toHaveBeenCalled()
  })

  it('AC-18 · stops the reminders', async () => {
    // Arrange
    const stop = vi.spyOn(reminderLinksApi, 'stop').mockResolvedValue({})
    const { user } = openStop()

    // Act
    await user.click(screen.getByRole('button', { name: 'Cancelar os lembretes' }))

    // Assert
    expect(await screen.findByRole('heading', { name: 'Lembretes cancelados' })).toBeInTheDocument()
    expect(stop).toHaveBeenCalledWith('t1')
    expect(screen.getByRole('heading', { name: 'Lembretes cancelados' })).toHaveFocus()
  })

  it.each([
    ['a link that is no longer valid', INVALID, REMINDER_MESSAGES.invalidLink],
    ['a network failure', OFFLINE, AUTH_MESSAGES.unexpected],
  ])('AC-18 · %s says so', async (_, error, message) => {
    // Arrange
    vi.spyOn(reminderLinksApi, 'stop').mockRejectedValue(error)
    const { user } = openStop()

    // Act
    await user.click(screen.getByRole('button', { name: 'Cancelar os lembretes' }))

    // Assert
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(message))
  })
})
