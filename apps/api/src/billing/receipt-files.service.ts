import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { MAX_RECEIPTS_PER_FILE, RECEIPT_MESSAGES } from '@favo/shared'
import type { ReceiptFile, ReceiptFileConfirmed, ReceiptFileData, ReceiptFilePreview, ReceiptPeriod } from '@favo/shared'
import { FiscalDataService } from '../accounts/fiscal-data.service'
import type { AuthContext } from '../auth/access-token.guard'
import { isUuid } from '../common/uuid'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { receiptCsv, receiptFileName } from './receipt-csv'
import { dateOf, dayOf, ReceiptsService, totalOf } from './receipts.service'

const WITH_ITEMS = { items: { orderBy: [{ paidOn: 'asc' }, { appointmentId: 'asc' }] } } satisfies Prisma.ReceiptFileInclude

type StoredFile = Prisma.ReceiptFileGetPayload<{ include: typeof WITH_ITEMS }>

/** SPEC-029: the files for Carnê-Leão. Each belongs to who prepared it, whose CPF is in it (AC-24). */
@Injectable()
export class ReceiptFilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly receipts: ReceiptsService,
    private readonly fiscalData: FiscalDataService,
  ) {}

  async preview(auth: AuthContext, period: ReceiptPeriod): Promise<ReceiptFilePreview> {
    await this.requireOwner(auth)
    const { accountId, userId } = auth
    const payments = (await this.receipts.payments(accountId, period)).reverse()
    const ready = payments.filter((payment) => payment.situation === 'ready')
    const total = totalOf(ready)
    const { name, crp } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, crp: true } })
    return {
      receipts: total.payments,
      amount: total.amount,
      firstDay: ready[0]?.paidOn ?? null,
      lastDay: ready.at(-1)?.paidOn ?? null,
      leftOut: payments
        .filter((payment) => payment.situation === 'missing_cpf')
        .map(({ patientName, paidOn, missing }) => ({ patientName, paidOn, missing })),
      professional: { name, crp: crp ?? '', hasCpf: Boolean((await this.fiscalData.get(userId)).cpf) },
    }
  }

  /** Keeps what the file says, so that it can be downloaded again as it was (AC-16 to AC-20). */
  async prepare(auth: AuthContext, { from, to, description }: ReceiptFileData): Promise<ReceiptFile> {
    await this.requireOwner(auth)
    const { accountId, userId } = auth
    const { taxRegime, cpf } = await this.fiscalData.get(userId)
    if (taxRegime === 'company') throw refused(RECEIPT_MESSAGES.company)
    if (!cpf) throw refused(RECEIPT_MESSAGES.ownCpf)
    const ready = (await this.receipts.payments(accountId, { from, to })).filter((payment) => payment.situation === 'ready')
    if (ready.length === 0) throw refused(RECEIPT_MESSAGES.noneReady)
    if (new Set(ready.map((payment) => payment.paidOn.slice(0, 4))).size > 1) throw refused(RECEIPT_MESSAGES.oneYear)
    if (ready.length > MAX_RECEIPTS_PER_FILE) throw refused(RECEIPT_MESSAGES.tooMany)
    const file = await this.prisma.receiptFile.create({
      data: {
        accountId,
        userId,
        from: dateOf(from),
        to: dateOf(to),
        description,
        professionalCpf: cpf,
        items: {
          create: ready.map(({ appointmentId, paidOn, amount, payer, payerCpf, patientCpf }) => ({
            appointmentId,
            paidOn: dateOf(paidOn),
            amount,
            payerName: payer?.name,
            payerRelationship: payer?.relationship,
            // Ready means that neither is missing
            payerCpf: payerCpf!,
            patientCpf: patientCpf!,
          })),
        },
      },
      include: WITH_ITEMS,
    })
    return toFile(file)
  }

  async get(auth: AuthContext, id: string): Promise<ReceiptFile> {
    return toFile(await this.find(auth, id))
  }

  async content(auth: AuthContext, id: string) {
    const file = await this.find(auth, id)
    const lines = file.items.map(({ paidOn, amount, payerCpf, patientCpf }) => ({ paidOn: dayOf(paidOn), amount: amount.toFixed(2), payerCpf, patientCpf }))
    return { name: toFile(file).fileName, bytes: receiptCsv(lines, file) }
  }

  /** "Já importei": marks as issued what is still paid as the file says; the rest changed since then (AC-22). */
  async confirm(auth: AuthContext, id: string): Promise<ReceiptFileConfirmed> {
    await this.requireOwner(auth)
    const { accountId } = auth
    const file = await this.find(auth, id)
    if (file.confirmedAt) {
      // Confirmed before: marking again could reach a payment undone and made anew since then
      const appointmentId = { in: file.items.map((item) => item.appointmentId) }
      return { issued: await this.prisma.receipt.count({ where: { accountId, appointmentId, issuedAt: { not: null } } }) }
    }
    const now = new Date()
    return this.prisma.$transaction(async (tx) => {
      const same = await tx.$queryRaw<{ id: string }[]>`
        SELECT a.id FROM receipt_file_items i JOIN appointments a ON a.id = i.appointment_id
        WHERE i.file_id = ${file.id}::uuid AND a.account_id = ${accountId}::uuid
          AND a.status = 'scheduled' AND a.paid_on = i.paid_on AND a.fee = i.amount
        ORDER BY a.id FOR UPDATE OF a`
      const ids = new Set(same.map((appointment) => appointment.id))
      const items = file.items.filter((item) => ids.has(item.appointmentId))
      // Who paid is kept as the file says, even if the payer of the patient changes later
      await tx.receipt.deleteMany({ where: { accountId, appointmentId: { in: [...ids] }, issuedAt: null } })
      await tx.receipt.createMany({
        data: items.map(({ appointmentId, payerName, payerRelationship, payerCpf }) => ({
          appointmentId,
          accountId,
          payerName,
          payerRelationship,
          payerCpf: payerName === null ? null : payerCpf,
          issuedAt: now,
        })),
        skipDuplicates: true,
      })
      await tx.receiptFile.updateMany({ where: { id: file.id, confirmedAt: null }, data: { confirmedAt: now } })
      return { issued: items.length }
    })
  }

  /** A file declares every payment of the account as income of whose CPF is in it, and nothing says who attended (AC-24). */
  private async requireOwner({ accountId, userId }: AuthContext) {
    const owners = await this.prisma.membership.count({ where: { accountId, userId, role: 'owner' } })
    if (owners === 0) throw new ForbiddenException({ message: RECEIPT_MESSAGES.ownerOnly })
  }

  private async find({ accountId, userId }: AuthContext, id: string) {
    const file = isUuid(id) ? await this.prisma.receiptFile.findFirst({ where: { id, accountId, userId }, include: WITH_ITEMS }) : null
    if (!file) throw new NotFoundException({ message: RECEIPT_MESSAGES.fileNotFound })
    return file
  }
}

function refused(message: string) {
  return new ConflictException({ message })
}

function toFile({ id, from, to, confirmedAt, items }: StoredFile): ReceiptFile {
  return {
    id,
    from: dayOf(from),
    to: dayOf(to),
    fileName: receiptFileName(dayOf(from), dayOf(to)),
    receipts: items.length,
    amount: items.reduce((sum, { amount }) => sum.plus(amount), new Prisma.Decimal(0)).toFixed(2),
    confirmed: confirmedAt !== null,
  }
}
