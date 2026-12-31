import { Injectable } from '@nestjs/common'
import type { FiscalData, FiscalDataUpdate } from '@favo/shared'
import { PrismaService } from '../prisma/prisma.service'

/** SPEC-029: how the signed-in psychologist is paid. It is hers, not of the account: the CPF in the receipts is of who attends. */
@Injectable()
export class FiscalDataService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string): Promise<FiscalData> {
    const data = await this.prisma.fiscalData.findUnique({ where: { userId }, select: { taxRegime: true, cpf: true } })
    return data ?? { taxRegime: null, cpf: null }
  }

  async save(userId: string, data: FiscalDataUpdate): Promise<FiscalData> {
    return this.prisma.fiscalData.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
      select: { taxRegime: true, cpf: true },
    })
  }
}
