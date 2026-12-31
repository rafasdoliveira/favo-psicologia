import { Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { AUTH_MESSAGES } from '@favo/shared'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import { SignUpService } from './sign-up.service'

const EMAIL = 'ana.souza@exemplo.com'

function serviceWith(findUnique: () => Promise<unknown>) {
  const prisma = { user: { findUnique } } as unknown as PrismaService
  const mail = { send: jest.fn<Promise<void>, []>() } as unknown as MailService
  return new SignUpService(prisma, mail, new ConfigService())
}

describe('SignUpService.resendConfirmation', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('AC-7 · answers without waiting for the lookup of the account', () => {
    // Arrange
    const service = serviceWith(() => new Promise(() => {}))

    // Act
    const answer = service.resendConfirmation(EMAIL)

    // Assert
    expect(answer).toEqual({ message: AUTH_MESSAGES.resendSent(EMAIL) })
  })

  it('AC-7 · answers the same when the database fails', async () => {
    // Arrange
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
    const service = serviceWith(() => Promise.reject(new Error('connection lost')))

    // Act
    const answer = service.resendConfirmation(EMAIL)
    await service.whenIdle()

    // Assert
    expect(answer).toEqual({ message: AUTH_MESSAGES.resendSent(EMAIL) })
  })

  it('AC-14 · logs a database failure of the resend without the address', async () => {
    // Arrange
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
    const service = serviceWith(() => Promise.reject(new Error(`connection lost for ${EMAIL}`)))

    // Act
    service.resendConfirmation(EMAIL)
    await service.whenIdle()

    // Assert
    expect(error).toHaveBeenCalledWith('Failed to issue the confirmation link (Error)')
    expect(JSON.stringify(error.mock.calls)).not.toContain(EMAIL)
  })
})

describe('SignUpService.signUp', () => {
  const data = {
    name: 'Ana Souza',
    crp: '06/123456',
    email: EMAIL,
    password: 'Segura#2026',
    acceptedTerms: true as const,
    features: { seesPatients: true, subletsRooms: false },
    document: null,
  }

  /** The e-mail belongs to an account waiting for confirmation; issuing its new link does what `transaction` does. */
  function serviceForUnconfirmed(transaction: () => Promise<unknown>) {
    const prisma = {
      user: {
        count: () => Promise.resolve(0),
        findUnique: () => Promise.resolve({ id: 'user-1', emailConfirmedAt: null }),
      },
      $transaction: transaction,
    } as unknown as PrismaService
    const mail = { send: jest.fn<Promise<void>, []>() } as unknown as MailService
    return new SignUpService(prisma, mail, new ConfigService())
  }

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('AC-8 · answers an e-mail waiting for confirmation without waiting for the new link', async () => {
    // Arrange
    const service = serviceForUnconfirmed(() => new Promise(() => {}))

    // Act
    const answer = await service.signUp(data)

    // Assert
    expect(answer).toEqual({ message: AUTH_MESSAGES.signUpSent(EMAIL) })
  })

  it('AC-8 · answers the same when issuing the new link fails, logging no address', async () => {
    // Arrange
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
    const service = serviceForUnconfirmed(() => Promise.reject(new Error(`connection lost for ${EMAIL}`)))

    // Act
    const answer = await service.signUp(data)
    await service.whenIdle()

    // Assert
    expect(answer).toEqual({ message: AUTH_MESSAGES.signUpSent(EMAIL) })
    expect(error).toHaveBeenCalledWith('Failed to issue the confirmation link (Error)')
    expect(JSON.stringify(error.mock.calls)).not.toContain(EMAIL)
  })
})
