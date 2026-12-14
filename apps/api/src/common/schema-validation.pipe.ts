import { BadRequestException, PipeTransform } from '@nestjs/common'
import { AUTH_MESSAGES, ValidationResult } from '@favo/shared'

/** Validates a body with a schema of `@favo/shared`, answering 400 with one message per invalid field. */
export class SchemaValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly parse: (value: unknown) => ValidationResult<T>) {}

  transform(value: unknown) {
    const result = this.parse(value)
    if (!result.success) throw new BadRequestException({ message: AUTH_MESSAGES.invalidData, fields: result.fields })
    return result.data
  }
}
