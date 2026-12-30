import { ConfigService } from '@nestjs/config'
import { createMailService } from './mail.module'
import { MailRefused } from './mail.service'
import { MailpitMailService } from './mailpit-mail.service'
import { ResendMailService } from './resend-mail.service'

const message = { to: 'ana@exemplo.com', subject: 'Assunto', text: 'Texto', html: '<p>Texto</p>' }

function config(values: Record<string, string>) {
  return new ConfigService(values)
}

describe('createMailService', () => {
  let fetchMock: jest.SpyInstance

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }))
  })

  afterEach(() => {
    fetchMock.mockRestore()
  })

  it('uses Mailpit when MAIL_DRIVER is not set', () => {
    // Act
    const mail = createMailService(config({}))

    // Assert
    expect(mail).toBeInstanceOf(MailpitMailService)
  })

  it('refuses an unknown MAIL_DRIVER', () => {
    // Act
    const create = () => createMailService(config({ MAIL_DRIVER: 'smtp' }))

    // Assert
    expect(create).toThrow('Unknown MAIL_DRIVER: smtp')
  })

  it('sends through Resend with the key and the sender', async () => {
    // Arrange
    const mail = createMailService(config({ MAIL_DRIVER: 'resend', RESEND_API_KEY: 'chave-falsa', MAIL_FROM: 'oi@favo.test' }))

    // Act
    await mail.send(message)

    // Assert
    expect(mail).toBeInstanceOf(ResendMailService)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.resend.com/emails')
    expect(init.headers).toMatchObject({ Authorization: 'Bearer chave-falsa' })
    expect(JSON.parse(init.body as string)).toEqual({
      from: 'Favo <oi@favo.test>',
      to: ['ana@exemplo.com'],
      subject: 'Assunto',
      text: 'Texto',
      html: '<p>Texto</p>',
    })
  })

  it.each([
    ['Favo, em nome de Helena Prado', '"Favo, em nome de Helena Prado" <oi@favo.test>'],
    ['Favo "<x@y>\r\nBcc: z', '"Favo x@yBcc: z" <oi@favo.test>'],
  ])('SPEC-031 AC-5 · says who the e-mail is from: %j', async (fromName, from) => {
    // Arrange
    const mail = createMailService(config({ MAIL_DRIVER: 'resend', RESEND_API_KEY: 'chave-falsa', MAIL_FROM: 'oi@favo.test' }))

    // Act
    await mail.send({ ...message, fromName })

    // Assert
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect((JSON.parse(init.body as string) as { from: string }).from).toBe(from)
  })

  it('sends through the Mailpit API at MAILPIT_URL', async () => {
    // Arrange
    const mail = createMailService(config({ MAILPIT_URL: 'http://mailpit:8025', MAIL_FROM: 'oi@favo.test' }))

    // Act
    await mail.send(message)

    // Assert
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('http://mailpit:8025/api/v1/send')
    expect(JSON.parse(init.body as string)).toMatchObject({
      From: { Email: 'oi@favo.test', Name: 'Favo' },
      To: [{ Email: 'ana@exemplo.com' }],
      Subject: 'Assunto',
    })
  })

  it('fails without the recipient in the error when the provider refuses the e-mail', async () => {
    // Arrange
    fetchMock.mockResolvedValue(new Response('{}', { status: 422 }))
    const mail = createMailService(config({ MAIL_DRIVER: 'resend', RESEND_API_KEY: 'chave-falsa' }))

    // Act
    const sending = mail.send(message)

    // Assert
    await expect(sending).rejects.toThrow(new MailRefused('Resend', 422))
  })

  it.each(['resend', 'mailpit'])('%s · gives up on a provider that does not answer, without calling it a refusal', async (driver) => {
    // Arrange
    const timeout = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort(new DOMException('Timed out', 'TimeoutError')))
    fetchMock.mockImplementation((_url, init: RequestInit) => Promise.reject(init.signal!.reason as Error))
    const mail = createMailService(config({ MAIL_DRIVER: driver, RESEND_API_KEY: 'chave-falsa' }))

    // Act
    const error: unknown = await mail.send(message).catch((reason: unknown) => reason)

    // Assert
    expect(error).not.toBeInstanceOf(MailRefused)
    expect(error).toMatchObject({ name: 'TimeoutError' })
    timeout.mockRestore()
  })
})
