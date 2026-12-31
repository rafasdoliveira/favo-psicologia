import {
  ANAMNESIS_MODELS,
  answerText,
  CLOSING_REASON_LABELS,
  currentVersion,
  DOCUMENT_MODELS,
  formatDateBr,
  formatPhone,
  RECORD_COPY_MESSAGES,
  RECORD_PART_LABELS,
  REFERRAL_AREA_LABELS,
  saoPauloParts,
} from '@favo/shared'
import type { AnamnesisAnswers, AnamnesisModelId, Care, DocumentPage, DocumentSection, DocumentSigner, DocumentType, RecordPart } from '@favo/shared'

/** What the record has, already read; the notes and the documents are the ones of the period, from the oldest to the newest. */
export interface RecordContent {
  patient: { name: string; socialName: string | null; birthDate: string; guardians: { name: string; relationship: string; phone: string }[] }
  care: Pick<Care, 'goals' | 'referrals' | 'closings'>
  anamnesis: { model: AnamnesisModelId; answers: AnamnesisAnswers; finished: boolean } | null
  notes: { sessionAt: Date; text: string }[]
  documents: { type: DocumentType; issuedOn: string }[]
}

type Block = DocumentSection['blocks'][number]

const block = (label: string | null, text: string): Block => ({ label, text })

function identification({ patient: { name, socialName, birthDate, guardians } }: RecordContent) {
  return [
    block('Nome completo', name),
    ...(socialName ? [block('Nome social', socialName)] : []),
    // Without the CPF, as every paper that leaves the system (SPEC-010, AC-14)
    block('Data de nascimento', formatDateBr(birthDate)),
    ...(guardians.length > 0
      ? [block('Responsáveis', guardians.map((guardian) => `${guardian.name}, ${guardian.relationship}, ${formatPhone(guardian.phone)}`).join('\n'))]
      : []),
  ]
}

function care({ care: { goals, referrals, closings } }: RecordContent) {
  const current = currentVersion(goals)
  return [
    ...(current ? [block('Demanda', current.demand), block('Objetivos', current.goals)] : []),
    ...referrals.map(({ date, area, professional, reason }) =>
      block(`Encaminhamento em ${formatDateBr(date)}`, `${REFERRAL_AREA_LABELS[area]}${professional ? `, ${professional}` : ''}\n${reason}`),
    ),
    ...closings.map(({ date, reason, summary, resumedAt }) =>
      block(
        `Encerramento em ${formatDateBr(date)}`,
        `Motivo: ${CLOSING_REASON_LABELS[reason]}\n${summary}${resumedAt ? `\nAcompanhamento retomado em ${formatDateBr(saoPauloParts(resumedAt).date)}.` : ''}`,
      ),
    ),
  ]
}

function anamnesis({ anamnesis: stored }: RecordContent) {
  if (!stored) return []
  const answered = ANAMNESIS_MODELS[stored.model].sections
    .flatMap(({ questions }) => questions)
    .filter(({ id }) => stored.answers[id])
    .map((question) => block(question.label, answerText(question, stored.answers[question.id])))
  return stored.finished ? answered : [block(null, RECORD_COPY_MESSAGES.unfinishedAnamnesis), ...answered]
}

function notes({ notes: written }: RecordContent) {
  return written.map(({ sessionAt, text }) => {
    const { date, time } = saoPauloParts(sessionAt)
    return block(`${formatDateBr(date)}, ${time}`, text)
  })
}

function documents({ documents: issued }: RecordContent) {
  return issued.map(({ type, issuedOn }) => block(null, `${DOCUMENT_MODELS[type].name}, ${formatDateBr(issuedOn)}.`))
}

const PARTS: Record<RecordPart, (content: RecordContent) => Block[]> = { identification, care, anamnesis, notes, documents }

interface CopyOptions {
  parts: RecordPart[]
  /** The days it covers, both included. */
  from: string
  to: string
  signer: DocumentSigner
  date: string
}

/** The whole record as it is handed over (SPEC-027, AC-2 to AC-5). */
export function recordPage(content: RecordContent, { parts, from, to, signer, date }: CopyOptions): DocumentPage {
  return {
    title: 'Prontuário psicológico',
    subtitle: `De ${formatDateBr(from)} a ${formatDateBr(to)}. Gerado em ${formatDateBr(date)}.`,
    sections: parts.map((part, index) => {
      const blocks = PARTS[part](content)
      return { title: `${index + 1}. ${RECORD_PART_LABELS[part]}`, blocks: blocks.length > 0 ? blocks : [block(null, RECORD_COPY_MESSAGES.noEntries)] }
    }),
    // The account has no address
    place: null,
    date,
    signer,
  }
}
