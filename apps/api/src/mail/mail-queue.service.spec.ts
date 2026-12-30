import { Logger } from '@nestjs/common'
import { MailQueue, PACE_MS, RETRY_AFTER_MS } from './mail-queue.service'
import { type MailMessage, MailRefused, MailService } from './mail.service'

const to = (address: string): MailMessage => ({ to: address, subject: 'Assunto', text: 'Texto', html: '<p>Texto</p>' })

describe('MailQueue', () => {
  let error: jest.SpyInstance
  let send: jest.Mock<Promise<void>, [MailMessage]>
  let queue: MailQueue

  const sent = () => send.mock.calls.map(([message]) => message.to)
  const add = (...addresses: string[]) => queue.add('send the notices', () => Promise.resolve(addresses.map(to)))

  beforeEach(() => {
    jest.useFakeTimers()
    error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
    send = jest.fn<Promise<void>, [MailMessage]>().mockResolvedValue(undefined)
    queue = new MailQueue({ send } as MailService)
  })

  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
  })

  it('SPEC-030 AC-12 · sends one e-mail after another, paced', async () => {
    // Arrange
    add('a@exemplo.com', 'b@exemplo.com')
    add('c@exemplo.com')

    // Act
    const steps: string[][] = []
    for (const ms of [0, PACE_MS - 1, 1, PACE_MS]) {
      await jest.advanceTimersByTimeAsync(ms)
      steps.push(sent())
    }

    // Assert
    expect(steps.map((step) => step.length)).toEqual([1, 1, 2, 3])
    expect(sent()).toEqual(['a@exemplo.com', 'b@exemplo.com', 'c@exemplo.com'])
  })

  it.each([429, 500, 503])('SPEC-030 AC-12 · tries again one answered with %i, before the next ones', async (status) => {
    // Arrange
    send.mockRejectedValueOnce(new MailRefused('Resend', status))
    add('a@exemplo.com', 'b@exemplo.com')

    // Act
    await jest.advanceTimersByTimeAsync(RETRY_AFTER_MS[0] + PACE_MS)

    // Assert
    expect(sent()).toEqual(['a@exemplo.com', 'a@exemplo.com', 'b@exemplo.com'])
    expect(error).not.toHaveBeenCalled()
  })

  it('SPEC-030 AC-12 · gives up after three times and goes on to the next', async () => {
    // Arrange
    send.mockImplementation((message) => (message.to === 'a@exemplo.com' ? Promise.reject(new MailRefused('Resend', 503)) : Promise.resolve()))
    add('a@exemplo.com', 'b@exemplo.com')

    // Act
    await jest.advanceTimersByTimeAsync(RETRY_AFTER_MS[0] + RETRY_AFTER_MS[1] + PACE_MS)

    // Assert
    expect(sent()).toEqual([...Array<string>(3).fill('a@exemplo.com'), 'b@exemplo.com'])
    expect(error).toHaveBeenCalledWith('Failed to send the notices (MailRefused)')
  })

  it.each([
    ['refused for what it is', new MailRefused('Resend', 422)],
    ['without an answer, which may have gone out', new TypeError('fetch failed')],
  ])('SPEC-030 AC-12 · does not try again one %s', async (_why, failure) => {
    // Arrange
    send.mockRejectedValueOnce(failure)
    add('a@exemplo.com')

    // Act
    await jest.advanceTimersByTimeAsync(60_000)

    // Assert
    expect(sent()).toEqual(['a@exemplo.com'])
  })

  it('waits for every e-mail before the shutdown', async () => {
    // Arrange
    add('a@exemplo.com', 'b@exemplo.com')

    // Act
    const closing = queue.onModuleDestroy().then(sent)
    await jest.advanceTimersByTimeAsync(PACE_MS)

    // Assert
    expect(await closing).toEqual(['a@exemplo.com', 'b@exemplo.com'])
  })
})
