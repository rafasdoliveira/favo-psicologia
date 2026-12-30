import type { ReceiptFile, ReceiptFilePreview, ReceiptList, ReceiptPayerOptions, ReceiptPayment } from '@favo/shared'

export const READY: ReceiptPayment = {
  appointmentId: 'r1',
  paidOn: '2026-12-30',
  patientName: 'Otávio Lins',
  payer: null,
  amount: '200.00',
  situation: 'ready',
}

export const MISSING: ReceiptPayment = {
  appointmentId: 'r2',
  paidOn: '2026-12-23',
  patientName: 'João Pedro Nunes',
  payer: { name: 'Carla Nunes', relationship: 'Mãe' },
  amount: '180.00',
  situation: 'missing_cpf',
}

export const ISSUED: ReceiptPayment = { ...READY, appointmentId: 'r3', paidOn: '2026-12-02', situation: 'issued' }

export function receiptList(overrides: Partial<ReceiptList> = {}): ReceiptList {
  return {
    receipts: [READY, MISSING, ISSUED],
    totals: {
      ready: { amount: '1300.00', payments: 7 },
      missing_cpf: { amount: '180.00', payments: 1 },
      issued: { amount: '3800.00', payments: 19 },
    },
    waiting: null,
    total: 27,
    page: 1,
    size: 10,
    ...overrides,
  }
}

export const NO_RECEIPTS = receiptList({
  receipts: [],
  totals: { ready: { amount: '0.00', payments: 0 }, missing_cpf: { amount: '0.00', payments: 0 }, issued: { amount: '0.00', payments: 0 } },
  total: 0,
})

/** The options of MISSING: a child, whose mother pays. */
export const PAYER_OPTIONS: ReceiptPayerOptions = {
  patientName: 'João Pedro Nunes',
  age: 8,
  patientCpf: null,
  guardians: [
    { id: 'g1', name: 'Carla Nunes', relationship: 'Mãe', cpf: null },
    { id: 'g2', name: 'Paulo Nunes', relationship: 'Pai', cpf: null },
  ],
  payerId: 'g1',
}

export const PREVIEW: ReceiptFilePreview = {
  receipts: 7,
  amount: '1300.00',
  firstDay: '2026-12-22',
  lastDay: '2026-12-30',
  leftOut: [{ patientName: 'João Pedro Nunes', paidOn: '2026-12-23', missing: ['payer', 'patient'] }],
  professional: { name: 'Helena Prado', crp: '06/123456', hasCpf: true },
}

export const FILE: ReceiptFile = {
  id: 'f1',
  from: '2026-12-01',
  to: '2026-12-31',
  fileName: 'recibos-dezembro-2026.csv',
  receipts: 7,
  amount: '1300.00',
  confirmed: false,
}
