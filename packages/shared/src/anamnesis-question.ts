/** How a question is answered: `short` and `long` are free text. */
export type AnswerKind = 'short' | 'long' | 'yesNo' | 'date' | 'phone'

export interface AnamnesisQuestion {
  /** The key of its answer, as stored: never change or reuse one. */
  id: string
  label: string
  help?: string
  kind: AnswerKind
  /** Needed to finish the anamnesis (SPEC-009, AC-9). */
  required?: true
}

export interface AnamnesisSection {
  title: string
  questions: AnamnesisQuestion[]
}

const question =
  (kind: AnswerKind) =>
  (id: string, label: string, help?: string): AnamnesisQuestion => ({ id, label, kind, ...(help && { help }) })

export const short = question('short')
export const long = question('long')
export const yesNo = question('yesNo')
export const date = question('date')
export const phone = question('phone')
