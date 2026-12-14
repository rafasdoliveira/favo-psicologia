import { Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PASSWORD_RESET_MESSAGES } from '@favo/shared'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import { PasswordResetService } from './password-reset.service'

const EMAIL = 'ana.souza@exemplo.com'

function serviceWith(findUnique: () => Promise<unknown>) {
  const prisma = { user: { findUnique } } as unknown as PrismaService
  const mail = { send: jest.fn<Promise<void>, []>() } as unknown as MailService
  return new PasswordResetService(prisma, mail, new ConfigService())
}

describe('PasswordResetService.forgotPassword', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('AC-5 · answers without waiting for the lookup of the account', () => {
    // Arrange
    const service = serviceWith(() => new Promise(() => {}))

    // Act
    const answer = service.forgotPassword(EMAIL)

    // Assert
    expect(answer).toEqual({ message: PASSWORD_RESET_MESSAGES.sent(EMAIL) })
  })

  it('AC-5 · answers the same when the database fails, logging no address', async () => {
    // Arrange
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
    const service = serviceWith(() => Promise.reject(new Error(`connection lost for ${EMAIL}`)))

    // Act
    const answer = service.forgotPassword(EMAIL)
    await service.whenIdle()

    // Assert
    expect(answer).toEqual({ message: PASSWORD_RESET_MESSAGES.sent(EMAIL) })
    expect(error).toHaveBeenCalledWith('Failed to issue the reset link (Error)')
    expect(JSON.stringify(error.mock.calls)).not.toContain(EMAIL)
  })
})
