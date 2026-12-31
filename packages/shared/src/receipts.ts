import { z } from 'zod'
import { addDays, APPOINTMENT_MESSAGES, daysBetween, formatDateBr, isRealDate, scheduleDate } from './appointments.js'
import { BILLING_MESSAGES, MAX_BILLING_DAYS } from './billing.js'
import { digitsOf, pageFields, PATIENT_MESSAGES } from './patients.js'
import { isValidCpf } from './tax-document.js'

/** Texts of SPEC-029 (receipts for Receita Saúde), as the psychologist reads them. */
export const RECEIPT_MESSAGES = {
  cpf: PATIENT_MESSAGES.cpf,
  taxRegime: 'Escolha como você atende.',
  fiscalDataSaved: 'Dados fiscais salvos.',
  fiscalDataLeave: 'O que você alterou nos seus dados fiscais ainda não foi salvo.',
  payer: 'Escolha quem paga.',
  payerSaved: 'CPF salvo.',
  situation: BILLING_MESSAGES.situation,
  notFound: 'Pagamento não encontrado.',
  fileNotFound: 'Arquivo não encontrado.',
  issued: 'O recibo deste pagamento já foi emitido.',
  description: 'Use até 255 caracteres, sem ponto e vírgula, aspas ou símbolos especiais.',
  company: 'Quem atende por empresa emite nota fiscal, não o recibo do Receita Saúde.',
  ownCpf: 'Informe seu CPF em Dados fiscais antes de gerar o arquivo.',
  oneYear: 'Gere um arquivo para cada ano.',
  tooMany: 'O arquivo aceita até 1.000 recibos. Escolha um período menor.',
  noneReady: 'Nenhum pagamento pronto neste período.',
  empty: 'Nenhum pagamento neste período.',
  emptySituation: 'Nenhum pagamento com esta situação neste período.',
  undoIssued: 'O recibo deste pagamento já foi emitido. Desfazer aqui não cancela o recibo: cancele-o também no Receita Saúde.',
  cancelIssued: 'O recibo deste pagamento já foi emitido. Cancelar aqui não cancela o recibo: cancele-o também no Receita Saúde.',
  undoToChangeDate: 'O recibo deste pagamento já foi emitido com esta data. Para mudar, desfaça o pagamento e cancele o recibo no Receita Saúde.',
  ownerOnly: 'Só quem é responsável pela conta prepara e confirma os arquivos dos recibos.',
  cancelIssuedMany: (count: number) =>
    count === 1
      ? '1 destes atendimentos já tem recibo emitido. Cancelar aqui não cancela o recibo: cancele-o também no Receita Saúde.'
      : `${count} destes atendimentos já têm recibo emitido. Cancelar aqui não cancela os recibos: cancele-os também no Receita Saúde.`,
  /** Cancelling an appointment of a series may take the following ones too. */
  cancelIssuedFollowing: (thisOne: boolean, following: number) => {
    const have = following === 1 && !thisOne ? 'já tem recibo emitido' : 'já têm recibo emitido'
    const who = thisOne ? `Este atendimento e ${following} dos seguintes` : `Dos atendimentos seguintes, ${following}`
    return `${who} ${have}. Cancelar aqui não cancela o recibo: cancele-o também no Receita Saúde.`
  },
  confirmImport: (count: number) =>
    count === 1
      ? 'O pagamento passa a constar como emitido e não entra em outro arquivo.'
      : `Os ${count} pagamentos passam a constar como emitidos e não entram em outro arquivo.`,
  payments: (count: number) => (count === 0 ? 'Nenhum pagamento' : count === 1 ? '1 pagamento' : `${count} pagamentos`),
  receipts: (count: number) => (count === 1 ? '1 recibo' : `${count} recibos`),
  leftOut: (count: number) => (count === 1 ? '1 pagamento fica de fora' : `${count} pagamentos ficam de fora`),
  imported: (count: number) => (count === 1 ? 'Já importei o recibo' : `Já importei os ${count} recibos`),
  alreadyConfirmed: 'Você já confirmou a importação deste arquivo.',
  waitingFile: (count: number) => (count === 1 ? '1 recibo no último arquivo que você baixou.' : `${count} recibos no último arquivo que você baixou.`),
  confirmed: (count: number) => (count === 1 ? '1 recibo marcado como emitido.' : `${count} recibos marcados como emitidos.`),
} as const

export const DEFAULT_RECEIPT_DESCRIPTION = 'Atendimento psicológico'
export const MAX_RECEIPTS_PER_FILE = 1000

// ── Fiscal data ────────────────────────────────────────────────────────────

/** `individual` issues receipts with the CPF; `company`, invoices with the CNPJ. */
export const TAX_REGIMES = ['individual', 'company'] as const
export type TaxRegime = (typeof TAX_REGIMES)[number]

export const TAX_REGIME_LABELS: Record<TaxRegime, string> = { individual: 'Pessoa física (CPF)', company: 'Empresa (CNPJ)' }

const cpf = z
  .string({ error: RECEIPT_MESSAGES.cpf })
  .transform(digitsOf)
  .refine(isValidCpf, { error: RECEIPT_MESSAGES.cpf })

export const fiscalDataSchema = z.discriminatedUnion(
  'taxRegime',
  [z.object({ taxRegime: z.literal('individual'), cpf }), z.object({ taxRegime: z.literal('company') }).transform((data) => ({ ...data, cpf: null }))],
  { error: RECEIPT_MESSAGES.taxRegime },
)

export type FiscalDataUpdate = z.output<typeof fiscalDataSchema>

export interface FiscalData {
  /** Null until she says it. */
  taxRegime: TaxRegime | null
  cpf: string | null
}

// ── Payments ───────────────────────────────────────────────────────────────

export const RECEIPT_SITUATIONS = ['ready', 'missing_cpf', 'issued'] as const
export type ReceiptSituation = (typeof RECEIPT_SITUATIONS)[number]

export const RECEIPT_SITUATION_LABELS: Record<ReceiptSituation, string> = { ready: 'Pronto', missing_cpf: 'Falta CPF', issued: 'Emitido' }

const period = { from: scheduleDate(APPOINTMENT_MESSAGES.date), to: scheduleDate(APPOINTMENT_MESSAGES.date) }

function checkPeriod({ from, to }: { from: string; to: string }, context: z.RefinementCtx) {
  if (!isRealDate(from) || !isRealDate(to)) return
  if (from <= to && daysBetween(from, to) < MAX_BILLING_DAYS) return
  context.addIssue({ code: 'custom', path: ['to'], message: BILLING_MESSAGES.period })
}

export const receiptPeriodSchema = z.object(period).superRefine(checkPeriod)

export const receiptListQuerySchema = z
  .object({ ...period, situation: z.enum(RECEIPT_SITUATIONS, { error: RECEIPT_MESSAGES.situation }).optional(), ...pageFields })
  .superRefine(checkPeriod)

/**
 * Who pays and the CPFs of a payment. `payerId` is the id of a guardian, or null when the patient pays; then only the
 * CPF of the patient counts.
 */
export const receiptPayerSchema = z
  .object({ payerId: z.string({ error: RECEIPT_MESSAGES.payer }).nullable(), payerCpf: z.string().nullish(), patientCpf: cpf, useForNext: z.boolean() })
  .transform((input, context) => {
    if (input.payerId === null) return { ...input, payerCpf: null }
    const digits = digitsOf(input.payerCpf ?? '')
    if (isValidCpf(digits)) return { ...input, payerCpf: digits }
    context.addIssue({ code: 'custom', path: ['payerCpf'], message: RECEIPT_MESSAGES.cpf })
    return z.NEVER
  })

/** The characters of the file, which is ISO-8859-1, without the ones that would break its fields. */
const FILE_TEXT = /^[\x20-\x7E\xA0-\xFF]+$/

export const receiptFileSchema = z
  .object({
    ...period,
    description: z
      .string({ error: RECEIPT_MESSAGES.description })
      .trim()
      .max(255, { error: RECEIPT_MESSAGES.description })
      .refine((text) => FILE_TEXT.test(text) && !/[;"]/.test(text), { error: RECEIPT_MESSAGES.description }),
  })
  .superRefine(checkPeriod)

export type ReceiptPeriod = z.output<typeof receiptPeriodSchema>
export type ReceiptListQuery = z.output<typeof receiptListQuerySchema>
export type ReceiptPayerInput = z.input<typeof receiptPayerSchema>
export type ReceiptPayerData = z.output<typeof receiptPayerSchema>
export type ReceiptFileData = z.output<typeof receiptFileSchema>

/** Until when Receita accepts the receipts of a year: the last day of February of the next one. */
export function lastDayToIssue(year: number) {
  return addDays(`${year + 1}-03-01`, -1)
}

/** "O recibo deve ser emitido na data do pagamento. Os de 2026 ainda são aceitos até 28/02/2027." */
export function issuingNotice(year: number, today: string) {
  const last = lastDayToIssue(year)
  return `O recibo deve ser emitido na data do pagamento. Os de ${year} ${today <= last ? 'ainda são' : 'foram'} aceitos até ${formatDateBr(last)}.`
}

export interface ReceiptPayer {
  name: string
  relationship: string
}

/** A payment and where its receipt stands. */
export interface ReceiptPayment {
  appointmentId: string
  /** YYYY-MM-DD */
  paidOn: string
  patientName: string
  /** Null when the patient pays. */
  payer: ReceiptPayer | null
  amount: string
  situation: ReceiptSituation
}

export interface ReceiptTotal {
  amount: string
  payments: number
}

export interface ReceiptList {
  receipts: ReceiptPayment[]
  /** Of the whole period, whatever the situation asked for. */
  totals: Record<ReceiptSituation, ReceiptTotal>
  /** The last file she prepared and did not confirm that she imported. */
  waiting: { id: string; receipts: number } | null
  total: number
  page: number
  size: number
}

export interface ReceiptPayerOptions {
  patientName: string
  /** Of today. */
  age: number
  patientCpf: string | null
  /** The guardians of the patient, who may pay too, each with the CPF already given. */
  guardians: (ReceiptPayer & { id: string; cpf: string | null })[]
  /** The id of the guardian who pays; null when it is the patient; undefined when who paid is no longer registered. */
  payerId?: string | null
}

export type MissingCpf = 'payer' | 'patient'

/** "Lívia Barreto, 23/12/2026: falta o CPF de quem paga." */
export function missingCpfText({ patientName, paidOn, missing }: { patientName: string; paidOn: string; missing: MissingCpf[] }) {
  const what = missing.length > 1 ? 'faltam o CPF de quem paga e o do paciente' : missing[0] === 'payer' ? 'falta o CPF de quem paga' : 'falta o CPF do paciente'
  return `${patientName}, ${formatDateBr(paidOn)}: ${what}.`
}

export interface ReceiptFilePreview {
  receipts: number
  amount: string
  /** The first and the last day of payment; null without a payment ready. */
  firstDay: string | null
  lastDay: string | null
  leftOut: { patientName: string; paidOn: string; missing: MissingCpf[] }[]
  professional: { name: string; crp: string; hasCpf: boolean }
}

export interface ReceiptFile {
  id: string
  /** The period asked for, YYYY-MM-DD. */
  from: string
  to: string
  fileName: string
  receipts: number
  amount: string
  confirmed: boolean
}

export interface ReceiptFileConfirmed {
  /** How many payments were marked as issued. */
  issued: number
}
