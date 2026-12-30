import { formatDateBr, monthPeriod, searchKey } from '@favo/shared'

export interface ReceiptLine {
  /** YYYY-MM-DD */
  paidOn: string
  /** In reais, with two decimals and a dot. */
  amount: string
  payerCpf: string
  patientCpf: string
}

/** "Rendimento do trabalho não assalariado" in the table of Receita. */
const INCOME_CODE = 'R01.001.001'
/** "Psicólogo" in the table of Receita. */
const OCCUPATION_CODE = '255'

/**
 * The file "Recibos do Receita Saúde" of Carnê-Leão, as in the official layout cited in SPEC-029: 16 fields, no header.
 * ISO-8859-1 and CRLF are the ones of the model file, since the page does not say them.
 */
export function receiptCsv(lines: ReceiptLine[], { description, professionalCpf }: { description: string; professionalCpf: string }) {
  const rows = lines.map(({ paidOn, amount, payerCpf, patientCpf }) =>
    [
      formatDateBr(paidOn),
      INCOME_CODE,
      OCCUPATION_CODE,
      amount.replace('.', ','),
      '', // deduction
      description,
      'PF',
      payerCpf,
      patientCpf,
      '', // reason of a CPF not informed
      '', // CNPJ
      '', // tax withheld
      '', // its value
      'S',
      professionalCpf,
      '', // registration number, only needed by who has two active ones
    ].join(';'),
  )
  return Buffer.from(rows.map((row) => `${row}\r\n`).join(''), 'latin1')
}

const month = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' })

/** "recibos-dezembro-2026.csv" for a whole month; the days, for another period. */
export function receiptFileName(from: string, to: string) {
  const whole = monthPeriod(from.slice(0, 7))
  if (from !== whole.from || to !== whole.to) return `recibos-${from}-a-${to}.csv`
  return `recibos-${searchKey(month.format(new Date(`${from}T00:00:00Z`)))}-${from.slice(0, 4)}.csv`
}
