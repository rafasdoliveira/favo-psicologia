import { z } from 'zod'
import { ANAMNESIS_SECTIONS, type AnamnesisQuestion } from './anamnesis-model.js'
import { isRealDate } from './appointments.js'
import { digitsOf, isPhone, PATIENT_MESSAGES, todayInSaoPaulo } from './patients.js'

/** Texts of SPEC-009 (fill in the anamnesis), as the psychologist reads them. */
export const ANAMNESIS_MESSAGES = {
  short: 'Use até 200 caracteres.',
  long: 'Use até 5.000 caracteres.',
  yesNo: 'Escolha Sim ou Não.',
  date: 'Informe uma data válida.',
  phone: PATIENT_MESSAGES.phone,
  unknownQuestion: 'Pergunta desconhecida.',
  required: 'Responda para finalizar.',
  missing: 'Faltam respostas obrigatórias:',
  revision: 'Recarregue a página e tente de novo.',
  saved: 'Anamnese salva.',
  finished: 'Anamnese finalizada.',
  alreadyFinished: 'Esta anamnese já foi finalizada.',
  outdated: 'Esta anamnese foi alterada em outra aba ou aparelho. Copie o que digitou e recarregue a página.',
  notYours: 'Somente quem preencheu a anamnese pode vê-la.',
  noAnswer: 'Sem resposta',
  leaveTitle: 'Sair sem salvar?',
  leave: 'As respostas digitadas nesta seção serão perdidas.',
} as const

export const ANAMNESIS_STATUSES = ['not_started', 'incomplete', 'finished'] as const
export type AnamnesisStatus = (typeof ANAMNESIS_STATUSES)[number]

export const ANAMNESIS_STATUS_LABELS: Record<AnamnesisStatus, string> = {
  not_started: 'Não iniciada',
  incomplete: 'Incompleta',
  finished: 'Finalizada',
}

export const YES_NO_LABELS: Record<string, string> = { yes: 'Sim', no: 'Não' }

/** The text of each answer by the id of its question; a question without an answer is not there. */
export type AnamnesisAnswers = Record<string, string>

export const ANAMNESIS_QUESTIONS = ANAMNESIS_SECTIONS.flatMap((section) => section.questions)
const QUESTION_BY_ID = new Map(ANAMNESIS_QUESTIONS.map((question) => [question.id, question]))

/** The answer as it is stored, or the message when it breaks the rule of its kind. */
function readAnswer({ kind }: AnamnesisQuestion, text: string): { value: string } | { message: string } {
  const accept = (valid: boolean, value = text) => (valid ? { value } : { message: ANAMNESIS_MESSAGES[kind] })
  switch (kind) {
    case 'short':
      return accept(text.length <= 200)
    case 'long':
      return accept(text.length <= 5000)
    case 'yesNo':
      return accept(Object.hasOwn(YES_NO_LABELS, text))
    case 'date':
      return accept(isRealDate(text) && text >= '1900-01-01' && text <= todayInSaoPaulo())
    case 'phone':
      return accept(isPhone(digitsOf(text)), digitsOf(text))
  }
}

export const anamnesisAnswersSchema = z.record(z.string(), z.unknown()).transform((sent, context) => {
  const answers: AnamnesisAnswers = {}
  const refuse = (id: string, message: string) => context.addIssue({ code: 'custom', path: [id], message })
  for (const [id, value] of Object.entries(sent)) {
    const question = QUESTION_BY_ID.get(id)
    if (!question) refuse(id, ANAMNESIS_MESSAGES.unknownQuestion)
    else if (typeof value === 'string') {
      // PostgreSQL refuses the null character and half of an emoji, which a paste may bring
      const text = value.replaceAll('\0', '').replace(/\p{Surrogate}/gu, '')
      if (!text.trim()) continue
      const read = readAnswer(question, text)
      if ('message' in read) refuse(id, read.message)
      else answers[id] = read.value
    } else if (value !== null) refuse(id, ANAMNESIS_MESSAGES[question.kind])
  }
  return answers
})

export function missingAnswers(answers: AnamnesisAnswers) {
  return ANAMNESIS_QUESTIONS.filter((question) => question.required && !answers[question.id])
}

/** Every answer, replacing the stored ones; `revision` is the one read, 0 before the first save. */
export const anamnesisSaveSchema = z
  .object({
    revision: z.int({ error: ANAMNESIS_MESSAGES.revision }).min(0, { error: ANAMNESIS_MESSAGES.revision }),
    answers: anamnesisAnswersSchema,
    finish: z.boolean().default(false),
  })
  .superRefine(({ answers, finish }, context) => {
    if (!finish) return
    for (const { id } of missingAnswers(answers)) {
      context.addIssue({ code: 'custom', path: ['answers', id], message: ANAMNESIS_MESSAGES.required })
    }
  })

export type AnamnesisSaveInput = z.input<typeof anamnesisSaveSchema>
export type AnamnesisSaveData = z.output<typeof anamnesisSaveSchema>

export interface Anamnesis {
  status: AnamnesisStatus
  revision: number
  answers: AnamnesisAnswers
  startedAt: string | null
  updatedAt: string | null
  finishedAt: string | null
}
