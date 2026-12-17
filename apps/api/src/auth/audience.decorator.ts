import { SetMetadata } from '@nestjs/common'

export const AUDIENCE = 'audience'

/** `account`: who has an account; `platform-admin`: the platform admin; `everyone`: any signed-in person. */
export type Audience = 'account' | 'platform-admin' | 'everyone'

/** Without it a route is only for who has an account, so a new one never opens to the platform admin by omission (ADR-023). */
export const For = (audience: Exclude<Audience, 'account'>) => SetMetadata(AUDIENCE, audience)
