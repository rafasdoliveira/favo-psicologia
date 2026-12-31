import { z } from 'zod'

/** What an account can do (ADR-022, SPEC-032): it always has at least one of them. */
export interface AccountFeatures {
  /** Schedule, patients, clinical records and finances. */
  seesPatients: boolean
  /** The place, its rooms and who rents them. */
  subletsRooms: boolean
}

export type AccountFeature = keyof AccountFeatures

export const ACCOUNT_FEATURES_MESSAGES = {
  none: 'Escolha ao menos uma opção.',
} as const

const hasOne = ({ seesPatients, subletsRooms }: AccountFeatures) => seesPatients || subletsRooms

const flag = z.boolean({ error: ACCOUNT_FEATURES_MESSAGES.none })

export const accountFeatures = z
  .object({ seesPatients: flag, subletsRooms: flag }, { error: ACCOUNT_FEATURES_MESSAGES.none })
  .refine(hasOne, { error: ACCOUNT_FEATURES_MESSAGES.none })

/** `crp` only counts for who has none and starts to see patients: the API checks it, knowing who asks (SPEC-032, AC-16 and AC-17). */
export const featuresUpdateSchema = z
  .object({ seesPatients: flag, subletsRooms: flag, crp: z.string().trim().max(20).nullish().catch(null) })
  .refine(hasOne, { error: ACCOUNT_FEATURES_MESSAGES.none, path: ['features'] })

export type FeaturesUpdate = z.output<typeof featuresUpdateSchema>
