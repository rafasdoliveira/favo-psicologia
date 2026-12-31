import { SetMetadata } from '@nestjs/common'
import type { AccountFeature } from '@favo/shared'

export const FEATURE = 'feature'

export type RequiredFeature = AccountFeature | 'any'

/**
 * What the account needs to have on for the route to answer (SPEC-032, AC-20). Without it a route is only for who
 * sees patients, so a new one never opens what is of patients by omission; `any` is for what every account has.
 */
export const Needs = (feature: Exclude<RequiredFeature, 'seesPatients'>) => SetMetadata(FEATURE, feature)
