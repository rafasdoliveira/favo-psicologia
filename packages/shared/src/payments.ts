import { z } from 'zod'
import { changeScope, scheduleDate } from './appointments.js'
import { amount, FEE_MESSAGE } from './money.js'
import { todayInSaoPaulo } from './patients.js'

/** Texts of SPEC-007 (fee and payment of an appointment), as the psychologist reads them. */
export const PAYMENT_MESSAGES = {
  fee: FEE_MESSAGE,
  paidOn: 'Informe uma data de pagamento válida, até hoje.',
  noFee: 'Valor não informado',
  noCharge: 'Sem cobrança',
  undoToChangeFee: 'Desfaça o pagamento para alterar o valor.',
  feeRequired: 'Informe o valor antes de registrar o pagamento.',
  notCharged: 'Este atendimento não tem cobrança.',
  feeUpdated: (count: number) => (count === 1 ? 'Valor atualizado.' : `Valor atualizado em ${count} atendimentos.`),
  paid: 'Pagamento registrado.',
  undone: 'Pagamento desfeito.',
} as const

export type PaymentStatus = 'paid' | 'pending' | 'cancelled'

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  paid: 'Pago',
  pending: 'Pendente',
  cancelled: 'Cancelado',
}

/** The fee is required, or null to take it out: a body without it would silently erase the one stored. */
export const feeChangeSchema = z.object({ fee: amount.nullable(), scope: changeScope })

export const paymentSchema = z.object({
  paidOn: scheduleDate(PAYMENT_MESSAGES.paidOn).refine((date) => date <= todayInSaoPaulo(), { error: PAYMENT_MESSAGES.paidOn }),
})

export type FeeChangeData = z.output<typeof feeChangeSchema>
export type PaymentData = z.output<typeof paymentSchema>
