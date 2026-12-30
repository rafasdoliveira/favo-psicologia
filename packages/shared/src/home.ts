import { formatDateBr } from './appointments.js'

const count = (total: number, one: string, many: string) => `${total.toLocaleString('pt-BR')} ${total === 1 ? one : many}`

/** Texts of SPEC-021 (the start page), as the psychologist reads them. */
export const HOME_MESSAGES = {
  noNext: 'Nenhum outro atendimento hoje.',
  noSessions: 'Nenhum atendimento hoje.',
  noNotes: 'Nenhuma evolução a escrever.',
  noneDue: 'Nenhum pagamento pendente.',
  next: (time: string) => `Seu próximo atendimento, às ${time}`,
  progress: (done: number, upcoming: number) => `${count(done, 'realizado', 'realizados')}, ${upcoming.toLocaleString('pt-BR')} a realizar`,
  paid: (total: number) => count(total, 'atendimento pago', 'atendimentos pagos'),
  due: (appointments: number, patients: number) =>
    `${count(appointments, 'atendimento', 'atendimentos')}, ${count(patients, 'paciente', 'pacientes')}`,
  incomplete: (total: number) => (total ? `${total.toLocaleString('pt-BR')} com anamnese incompleta` : 'Nenhuma anamnese incompleta'),
  notes: (total: number) => count(total, 'sessão sem evolução', 'sessões sem evolução'),
  reviews: (total: number) => count(total, 'paciente com objetivos a rever', 'pacientes com objetivos a rever'),
  /** What a screen reader hears for the numbers of the menu. */
  notesInMenu: (total: number) => count(total, 'evolução a escrever', 'evoluções a escrever'),
  dueInMenu: (patients: number) => count(patients, 'paciente com pagamento pendente', 'pacientes com pagamento pendente'),
  more: (total: number) => `e mais ${total.toLocaleString('pt-BR')}`,
} as const

/** How many the lists of notes and of payments show; the rest is only counted. */
export const HOME_LIST_SIZE = 5
/** How far back a session without a note is still looked for. */
export const HOME_NOTE_DAYS = 30

/** By the hour in Brasília ("14:00"). */
export function greeting(time: string) {
  if (time >= '05:00' && time < '12:00') return 'Bom dia'
  return time >= '12:00' && time < '18:00' ? 'Boa tarde' : 'Boa noite'
}

const longDate = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const longMonth = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' })
const utc = (date: string) => new Date(`${date}T00:00:00Z`)

/** "Quarta, 30 de dezembro" for a YYYY-MM-DD date. */
export function longDateBr(date: string) {
  const text = longDate.format(utc(date)).replace('-feira', '')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** "dezembro" for a YYYY-MM-DD date. */
export function monthName(date: string) {
  return longMonth.format(utc(date))
}

/** "Hoje", "Ontem" or "28/12". */
export function recentDay(date: string, today: string) {
  if (date === today) return 'Hoje'
  const days = Math.round((utc(today).getTime() - utc(date).getTime()) / 86_400_000)
  return days === 1 ? 'Ontem' : formatDateBr(date).slice(0, 5)
}

export interface HomeNext {
  appointmentId: string
  patientId: string
  /** The name shown of the patient, here and in the lists. */
  patientName: string
  start: string
  age: number
  /** Only of a patient under 18. */
  guardian: { name: string; relationship: string } | null
}

/** What needs attention now, in one answer. Money is in reais, as text with two decimals. */
export interface Home {
  /** The first session of today that has not started. */
  next: HomeNext | null
  today: { id: string; patientName: string; start: string }[]
  /** The scheduled sessions of this month, in Brasília. */
  month: { appointments: number; done: number; upcoming: number; received: string; paid: number }
  /** What has started and was not paid, of any date. */
  due: { amount: string; appointments: number; patients: number; first: { patientId: string; patientName: string; amount: string }[] }
  patients: { active: number; incompleteAnamneses: number }
  /** The sessions of the last days without a progress note. */
  notes: { total: number; first: { appointmentId: string; patientId: string; patientName: string; start: string }[] }
  /** The patients whose goals reached the date to review, the oldest date first (SPEC-025). */
  reviews: { total: number; first: { patientId: string; patientName: string; reviewOn: string }[] }
}
