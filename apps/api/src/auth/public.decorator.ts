import { SetMetadata } from '@nestjs/common'

export const IS_PUBLIC = 'isPublic'

/** A route that answers without an access token; every other route requires one. */
export const Public = () => SetMetadata(IS_PUBLIC, true)
