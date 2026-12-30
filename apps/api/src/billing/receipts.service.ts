import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { ageOn, AUTH_MESSAGES, PATIENT_MESSAGES, RECEIPT_MESSAGES, RECEIPT_SITUATIONS, todayInSaoPaulo } from '@favo/shared'
import type {
  MissingCpf,
  ReceiptList,
  ReceiptListQuery,
  ReceiptPayer,
  ReceiptPayerData,
  ReceiptPayerOptions,
  ReceiptPeriod,
  ReceiptSituation,
  ReceiptTotal,
} from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { isUuid } from '../common/uuid'
import { Prisma } from '../generated/prisma/client'
import { isCpfTaken } from '../patients/patients.service'
import { isMinor } from '../patients/recipient'
import { PrismaService } from '../prisma/prisma.service'

/** The notes, clinical content, are not loaded. */
const PAYMENT = {
  id: true,
  fee: true,
  paidOn: true,
  receipt: true,
  patient: {
    select: {
      id: true,
      name: true,
      socialName: true,
      birthDate: true,
      cpf: true,
      receiptPayer: true,
      guardians: { select: { id: true, name: true, relationship: true }, orderBy: { position: 'asc' } },
    },
  },
} as const

type StoredPayment = Prisma.AppointmentGetPayload<{ select: typeof PAYMENT }>

export interface Payment {
  appointmentId: string
  paidOn: string
  patientName: string
  payer: ReceiptPayer | null
  payerCpf: string | null
  patientCpf: string | null
  amount: Prisma.Decimal
  missing: MissingCpf[]
  situation: ReceiptSituation
}

/** What has a receipt: paid, not cancelled and charged (SPEC-029, AC-6). */
const PAID = { status: 'scheduled', fee: { gt: 0 }, paidOn: { not: null } } satisfies Prisma.AppointmentWhereInput

/** SPEC-029: the payments of an account and where their receipts stand. Every query is filtered by the account. */
@Injectable()
export class ReceiptsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The payments made on the days asked for, the newest first. */
  async payments(accountId: string, { from, to }: ReceiptPeriod): Promise<Payment[]> {
    const payments = await this.prisma.appointment.findMany({
      where: { ...PAID, accountId, paidOn: { gte: dateOf(from), lte: dateOf(to) } },
      select: PAYMENT,
      orderBy: [{ paidOn: 'desc' }, { startsAt: 'desc' }, { id: 'desc' }],
    })
    return payments.map(toPayment)
  }

  /**
   * The situation depends on the age on the day and on whom was chosen to pay, so it is worked out here and not in the
   * database: a period has at most a year of payments of one account.
   */
  async list({ accountId, userId }: AuthContext, query: ReceiptListQuery): Promise<ReceiptList> {
    const { situation, page, size } = query
    const payments = await this.payments(accountId, query)
    const found = situation ? payments.filter((payment) => payment.situation === situation) : payments
    const totals = Object.fromEntries(
      RECEIPT_SITUATIONS.map((each) => [each, totalOf(payments.filter((payment) => payment.situation === each))]),
    ) as Record<ReceiptSituation, ReceiptTotal>
    return {
      receipts: found.slice((page - 1) * size, page * size).map(({ appointmentId, paidOn, patientName, payer, amount, situation: its }) => ({
        appointmentId,
        paidOn,
        patientName,
        payer,
        amount: amount.toFixed(2),
        situation: its,
      })),
      totals,
      waiting: await this.waiting(accountId, userId),
      total: found.length,
      page,
      size,
    }
  }

  async payerOptions(accountId: string, appointmentId: string): Promise<ReceiptPayerOptions> {
    const payment = await this.find(this.prisma, accountId, appointmentId)
    const { patient } = payment
    const { payer, payerCpf } = payerOf(payment)
    const isPayer = (guardian: ReceiptPayer) => payer?.name === guardian.name && payer.relationship === guardian.relationship
    return {
      patientName: patient.socialName ?? patient.name,
      age: ageOn(dayOf(patient.birthDate), todayInSaoPaulo()),
      patientCpf: patient.cpf,
      guardians: patient.guardians.map(({ id, name, relationship }) => ({ id, name, relationship, cpf: isPayer({ name, relationship }) ? payerCpf : null })),
      payerId: payer ? patient.guardians.find(isPayer)?.id : null,
    }
  }

  /** Who pays and the two CPFs, for this payment or also for the ones without a choice of their own (AC-11 to AC-14). */
  async choosePayer(accountId: string, appointmentId: string, data: ReceiptPayerData): Promise<ReceiptPayerOptions> {
    await this.prisma
      .$transaction(async (tx) => {
        // The confirmation of a file takes the same lock: a receipt never changes after it was issued
        if (isUuid(appointmentId)) await tx.$queryRaw`SELECT id FROM appointments WHERE id = ${appointmentId}::uuid AND account_id = ${accountId}::uuid FOR UPDATE`
        const { patient, receipt } = await this.find(tx, accountId, appointmentId)
        if (receipt?.issuedAt) throw new ConflictException({ message: RECEIPT_MESSAGES.issued })
        const guardian = patient.guardians.find(({ id }) => id === data.payerId)
        if (data.payerId !== null && !guardian) {
          throw new BadRequestException({ message: AUTH_MESSAGES.invalidData, fields: { payerId: RECEIPT_MESSAGES.payer } })
        }
        await tx.patient.update({ where: { id: patient.id, accountId }, data: { cpf: data.patientCpf } })
        const [name, relationship] = [guardian?.name ?? null, guardian?.relationship ?? null]
        await tx.receipt.deleteMany({ where: { appointmentId, accountId } })
        if (data.useForNext) {
          const payer = { name, relationship, cpf: data.payerCpf }
          await tx.receiptPayer.upsert({ where: { patientId: patient.id }, create: { patientId: patient.id, accountId, ...payer }, update: payer })
        } else {
          await tx.receipt.create({ data: { appointmentId, accountId, payerName: name, payerRelationship: relationship, payerCpf: data.payerCpf } })
        }
      })
      .catch((error: unknown) => {
        if (!isCpfTaken(error)) throw error
        throw new ConflictException({ message: PATIENT_MESSAGES.cpfTaken, fields: { patientCpf: PATIENT_MESSAGES.cpfTaken } })
      })
    return this.payerOptions(accountId, appointmentId)
  }

  /** Another account's payment, or an appointment that has no receipt, answers as one that does not exist (AC-24). */
  private async find(tx: Prisma.TransactionClient, accountId: string, id: string) {
    const payment = isUuid(id) ? await tx.appointment.findFirst({ where: { ...PAID, id, accountId }, select: PAYMENT }) : null
    if (!payment) throw new NotFoundException({ message: RECEIPT_MESSAGES.notFound })
    return payment
  }

  /** Her last file, if she did not say that she imported it and it still has something to issue (AC-21). */
  private async waiting(accountId: string, userId: string) {
    const last = await this.prisma.receiptFile.findFirst({
      where: { accountId, userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        confirmedAt: true,
        _count: { select: { items: true } },
        items: { where: { appointment: { ...PAID, OR: [{ receipt: null }, { receipt: { issuedAt: null } }] } }, take: 1, select: { fileId: true } },
      },
    })
    return last && !last.confirmedAt && last.items.length > 0 ? { id: last.id, receipts: last._count.items } : null
  }
}

/** Who pays: of this payment, of the patient, or by the age on the day of the payment. */
function payerOf({ receipt, patient, paidOn }: StoredPayment): { payer: ReceiptPayer | null; payerCpf: string | null } {
  if (receipt) return { payer: person(receipt.payerName, receipt.payerRelationship), payerCpf: receipt.payerCpf }
  if (patient.receiptPayer) {
    const { name, relationship, cpf } = patient.receiptPayer
    return { payer: person(name, relationship), payerCpf: cpf }
  }
  const guardian = isMinor(patient, dayOf(paidOn!)) ? patient.guardians[0] : undefined
  return { payer: guardian ? { name: guardian.name, relationship: guardian.relationship } : null, payerCpf: null }
}

function person(name: string | null, relationship: string | null) {
  return name === null ? null : { name, relationship: relationship ?? '' }
}

function toPayment(payment: StoredPayment): Payment {
  const { patient, receipt } = payment
  const { payer, payerCpf: guardianCpf } = payerOf(payment)
  const payerCpf = payer ? guardianCpf : patient.cpf
  const missing: MissingCpf[] = [...(payer && !payerCpf ? (['payer'] as const) : []), ...(patient.cpf ? [] : (['patient'] as const))]
  return {
    appointmentId: payment.id,
    paidOn: dayOf(payment.paidOn!),
    patientName: patient.socialName ?? patient.name,
    payer,
    payerCpf,
    patientCpf: patient.cpf,
    amount: payment.fee!,
    missing,
    situation: receipt?.issuedAt ? 'issued' : missing.length ? 'missing_cpf' : 'ready',
  }
}

export function totalOf(payments: Payment[]): ReceiptTotal {
  return { amount: payments.reduce((sum, { amount }) => sum.plus(amount), new Prisma.Decimal(0)).toFixed(2), payments: payments.length }
}

export function dayOf(date: Date) {
  return date.toISOString().slice(0, 10)
}

export function dateOf(day: string) {
  return new Date(`${day}T00:00:00Z`)
}
