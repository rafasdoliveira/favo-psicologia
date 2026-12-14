import { ConflictException } from '@nestjs/common'
import { PATIENT_MESSAGES } from '@favo/shared'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { PatientsService } from './patients.service'

const ADULT = {
  name: 'Maria Oliveira',
  socialName: null,
  birthDate: '1991-05-20',
  phone: '11912345678',
  email: null,
  cpf: '52998224725',
  guardians: [],
}

/** A unique violation as the pg driver adapter reports it. */
function uniqueViolation(index: string) {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: Prisma.prismaVersion.client,
    meta: { driverAdapterError: { cause: { kind: 'UniqueConstraintViolation', constraint: { index } } } },
  })
}

function serviceWhereCreateFails(error: Error) {
  const prisma = {
    patient: { count: () => Promise.resolve(0), create: () => Promise.reject(error) },
  } as unknown as PrismaService
  return new PatientsService(prisma)
}

describe('PatientsService.create', () => {
  it('AC-12 · answers 409 with the CPF message when another request stored the same CPF first', async () => {
    // Arrange
    const service = serviceWhereCreateFails(uniqueViolation('patients_account_id_cpf_key'))

    // Act
    const creating = service.create('account-1', ADULT)

    // Assert
    await expect(creating).rejects.toThrow(ConflictException)
    await expect(creating).rejects.toThrow(PATIENT_MESSAGES.cpfTaken)
  })

  it('AC-12 · does not blame the CPF for a unique violation of another constraint', async () => {
    // Arrange
    const violation = uniqueViolation('guardians_patient_id_position_key')
    const service = serviceWhereCreateFails(violation)

    // Act
    const creating = service.create('account-1', ADULT)

    // Assert
    await expect(creating).rejects.toBe(violation)
  })
})
