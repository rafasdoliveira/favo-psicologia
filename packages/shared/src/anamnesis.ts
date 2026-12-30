import { z } from 'zod'
import { ANAMNESIS_MODEL_IDS, anamnesisQuestions, type AnamnesisModelId, type AnamnesisQuestion, DEFAULT_ANAMNESIS_MODEL } from './anamnesis-model.js'
import { formatDateBr, isRealDate } from './appointments.js'
import { digitsOf, formatPhone, isPhone, PATIENT_MESSAGES, todayInSaoPaulo } from './patients.js'
import { storableText } from './text.js'

/** Texts of the anamnesis (SPEC-009, SPEC-010, SPEC-019), as the psychologist reads them. */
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
  unchanged: 'Nenhuma resposta foi alterada.',
  notFinished: 'Finalize a anamnese antes de corrigir.',
  corrected: 'Correção salva. A versão anterior continua no histórico.',
  versionNotFound: 'Versão não encontrada.',
  model: 'Escolha um modelo da lista.',
  modelFixed: 'O modelo não pode ser trocado depois de iniciada a anamnese.',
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

/** A stored answer as it is read. */
export function answerText({ kind }: AnamnesisQuestion, answer: string) {
  if (kind === 'yesNo') return YES_NO_LABELS[answer]
  if (kind === 'date') return formatDateBr(answer)
  return kind === 'phone' ? formatPhone(answer) : answer
}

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

/** What was sent as it is stored, against the questions of the model; each answer refused becomes an issue. */
function readAnswers(model: AnamnesisModelId, sent: Record<string, unknown>, context: z.RefinementCtx) {
  const questions = new Map(anamnesisQuestions(model).map((question) => [question.id, question]))
  const answers: AnamnesisAnswers = {}
  const refuse = (id: string, message: string) => context.addIssue({ code: 'custom', path: ['answers', id], message })
  for (const [id, value] of Object.entries(sent)) {
    const question = questions.get(id)
    if (!question) refuse(id, ANAMNESIS_MESSAGES.unknownQuestion)
    else if (typeof value === 'string') {
      const text = storableText(value)
      if (!text.trim()) continue
      const read = readAnswer(question, text)
      if ('message' in read) refuse(id, read.message)
      else answers[id] = read.value
    } else if (value !== null) refuse(id, ANAMNESIS_MESSAGES[question.kind])
  }
  return answers
}

function requireAnswers({ model, answers }: { model: AnamnesisModelId; answers: AnamnesisAnswers }, context: z.RefinementCtx) {
  for (const { id, required } of anamnesisQuestions(model)) {
    if (required && !answers[id]) context.addIssue({ code: 'custom', path: ['answers', id], message: ANAMNESIS_MESSAGES.required })
  }
}

/** Every answer, replacing the stored ones; `revision` is the one read, 0 before the first save. */
const sentAnswers = {
  model: z.enum(ANAMNESIS_MODEL_IDS, { error: ANAMNESIS_MESSAGES.model }).default(DEFAULT_ANAMNESIS_MODEL),
  revision: z.int({ error: ANAMNESIS_MESSAGES.revision }).min(0, { error: ANAMNESIS_MESSAGES.revision }),
  answers: z.record(z.string(), z.unknown()),
}

export const anamnesisSaveSchema = z
  .object({ ...sentAnswers, finish: z.boolean().default(false) })
  .transform((sent, context) => ({ ...sent, answers: readAnswers(sent.model, sent.answers, context) }))
  .superRefine((read, context) => {
    if (read.finish) requireAnswers(read, context)
  })

/** The correction of a finished anamnesis, which cannot lose a required answer (SPEC-010, AC-4). */
export const anamnesisCorrectionSchema = z
  .object(sentAnswers)
  .transform((sent, context) => ({ ...sent, answers: readAnswers(sent.model, sent.answers, context) }))
  .superRefine(requireAnswers)

/** If both have the same answers, whatever their order. */
export function sameAnswers(a: AnamnesisAnswers, b: AnamnesisAnswers) {
  return Object.keys({ ...a, ...b }).every((id) => (a[id] ?? '') === (b[id] ?? ''))
}

export type AnamnesisCorrectionInput = z.input<typeof anamnesisCorrectionSchema>
export type AnamnesisCorrectionData = z.output<typeof anamnesisCorrectionSchema>
export type AnamnesisSaveInput = z.input<typeof anamnesisSaveSchema>
export type AnamnesisSaveData = z.output<typeof anamnesisSaveSchema>

/** Who filled it in, as the printed page shows (SPEC-010, AC-14). */
export interface AnamnesisPsychologist {
  name: string
  crp: string
}

export interface Anamnesis {
  status: AnamnesisStatus
  /** Null before the first save, which fixes it (SPEC-019). */
  model: AnamnesisModelId | null
  revision: number
  answers: AnamnesisAnswers
  startedAt: string | null
  updatedAt: string | null
  finishedAt: string | null
  /** The number of the current version; null before finishing (SPEC-010). */
  version: number | null
  /** When the current version was saved, if it is a correction. */
  correctedAt: string | null
  /** Null before the first save. */
  psychologist: AnamnesisPsychologist | null
}

export interface AnamnesisVersionSummary {
  number: number
  savedAt: string
}

/** The newest first. */
export interface AnamnesisVersionList {
  versions: AnamnesisVersionSummary[]
}

export interface AnamnesisVersion extends AnamnesisVersionSummary {
  model: AnamnesisModelId
  answers: AnamnesisAnswers
  /** Null for the current version. */
  replacedAt: string | null
  psychologist: AnamnesisPsychologist
}
