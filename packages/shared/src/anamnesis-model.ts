import { ADULT_SECTIONS } from './anamnesis-adult-model.js'
import { CHILD_SECTIONS } from './anamnesis-child-model.js'
import { ADULT_AGE } from './patients.js'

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

export interface AnamnesisModel {
  /** In the choice and beside the status. */
  name: string
  /** Of the page and of the paper. */
  title: string
  description: string
  sections: AnamnesisSection[]
}

/**
 * The models the platform offers, by the id stored with each anamnesis, in the order of the choice (SPEC-019).
 * In production the questions of a model never change: a new wording would change what an old record says it asked.
 */
export const ANAMNESIS_MODELS = {
  child_adolescent: {
    name: 'Infantojuvenil',
    title: 'Anamnese infantojuvenil',
    description: 'Para crianças e adolescentes, respondida com a família.',
    sections: CHILD_SECTIONS,
  },
  adult: {
    name: 'Adulto',
    title: 'Anamnese de adulto',
    description: 'Para adultos: demanda, saúde, história de vida, relações e trabalho.',
    sections: ADULT_SECTIONS,
  },
} satisfies Record<string, AnamnesisModel>

export type AnamnesisModelId = keyof typeof ANAMNESIS_MODELS

export const ANAMNESIS_MODEL_IDS = Object.keys(ANAMNESIS_MODELS) as AnamnesisModelId[]

/** The one of a save that does not say it. */
export const DEFAULT_ANAMNESIS_MODEL: AnamnesisModelId = 'child_adolescent'

/** The one already selected in the choice, for a patient of this age. */
export function suggestedAnamnesisModel(age: number): AnamnesisModelId {
  return age >= ADULT_AGE ? 'adult' : 'child_adolescent'
}

export function anamnesisQuestions(model: AnamnesisModelId): AnamnesisQuestion[] {
  return ANAMNESIS_MODELS[model].sections.flatMap((section) => section.questions)
}
