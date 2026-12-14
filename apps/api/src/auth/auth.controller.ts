import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common'
import { confirmEmailSchema, emailOnlySchema, signUpSchema, validate } from '@favo/shared'
import type { EmailOnlyInput, SignUpData } from '@favo/shared'
import { RateLimit } from '../common/rate-limit.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { SignUpService } from './sign-up.service'

const FIFTEEN_MINUTES = 15 * 60 * 1000
// Sign-ups and resends share one counter per IP (SPEC-001, AC-12)
const SIGN_UP_LIMIT = { bucket: 'sign-up', limit: 5, windowMs: FIFTEEN_MINUTES }

@Controller('auth')
export class AuthController {
  constructor(private readonly signUpService: SignUpService) {}

  @Post('sign-up')
  @RateLimit(SIGN_UP_LIMIT)
  signUp(@Body(new SchemaValidationPipe((body) => validate(signUpSchema, body))) body: SignUpData) {
    return this.signUpService.signUp(body)
  }

  @Post('confirm-email')
  @HttpCode(HttpStatus.OK)
  confirmEmail(@Body() body: unknown) {
    const parsed = validate(confirmEmailSchema, body)
    // A malformed token is just a link that is not valid (AC-6)
    return this.signUpService.confirmEmail(parsed.success ? parsed.data.token : '')
  }

  @Post('resend-confirmation')
  @HttpCode(HttpStatus.OK)
  @RateLimit(SIGN_UP_LIMIT)
  resendConfirmation(@Body(new SchemaValidationPipe((body) => validate(emailOnlySchema, body))) body: EmailOnlyInput) {
    return this.signUpService.resendConfirmation(body.email)
  }
}
