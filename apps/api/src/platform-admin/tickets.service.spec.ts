import { ConflictException } from '@nestjs/common'
import { SUPPORT_MESSAGES } from '@favo/shared'
import { PrismaService } from '../prisma/prisma.service'
import { TicketsService } from './tickets.service'

const ID = '0b9f1c52-6d0a-4f43-9a4b-6f1e2f3a4b5c'
const SEEN = '5c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const AT = new Date('2026-12-17T12:00:00Z')

function ticket(status: 'open' | 'answered' | 'closed', lastMessageId = SEEN) {
  return {
    id: ID,
    number: 1038,
    subject: 'Agenda não abre',
    status,
    createdAt: AT,
    lastMessageAt: AT,
    lastActivityAt: AT,
    closedAt: null,
    closedBy: null,
    linkedTo: null,
    continuedIn: [],
    account: { name: 'Consultório Ana Souza' },
    user: { name: 'Ana Souza', email: 'ana.souza@exemplo.com' },
    messages: [{ id: lastMessageId, author: 'user', text: 'Não abre.', createdAt: AT }],
  }
}

/** The ticket read before the update, and the one read after it, which another request changed in between. */
function serviceWhereTheCloseFindsItChanged(after: ReturnType<typeof ticket>) {
  const prisma = {
    supportTicket: {
      findFirst: jest.fn().mockResolvedValueOnce(ticket('answered')).mockResolvedValue(after),
      updateMany: () => Promise.resolve({ count: 0 }),
      findUnique: () => Promise.resolve(after),
    },
  } as unknown as PrismaService
  return new TicketsService(prisma)
}

// SPEC-015 · what the close does when another request changes the ticket while it runs
describe('TicketsService.close', () => {
  it('AC-10 · answers 409 when a message arrived between reading the ticket and closing it', async () => {
    // Arrange
    const service = serviceWhereTheCloseFindsItChanged(ticket('open', 'a-newer-message'))

    // Act
    const closing = service.close(ID, { lastMessageId: SEEN })

    // Assert
    await expect(closing).rejects.toThrow(ConflictException)
    await expect(closing).rejects.toThrow(SUPPORT_MESSAGES.newMessage)
  })

  it('AC-10 · answers with the ticket when another admin closed it in the meantime', async () => {
    // Arrange
    const service = serviceWhereTheCloseFindsItChanged(ticket('closed'))

    // Act
    const closed = await service.close(ID, { lastMessageId: SEEN })

    // Assert
    expect(closed).toMatchObject({ id: ID, status: 'closed' })
  })
})
