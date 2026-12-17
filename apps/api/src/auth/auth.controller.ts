import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common'
import {
  AUTH_MESSAGES,
  confirmEmailSchema,
  emailOnlySchema,
  PASSWORD_RESET_MESSAGES,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  validate,
} from '@favo/shared'
import type { EmailOnlyInput, SignUpData } from '@favo/shared'
import type { Request, Response } from 'express'
import { RateLimit } from '../common/rate-limit.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { Auth, type SessionContext } from './access-token.guard'
import { For } from './audience.decorator'
import { Public } from './public.decorator'
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './refresh-cookie'
import { PasswordResetService } from './password-reset.service'
import { IssuedSession, SessionService } from './session.service'
import { SignUpService } from './sign-up.service'

const FIFTEEN_MINUTES = 15 * 60 * 1000
// Sign-ups and resends share one counter per IP (SPEC-001, AC-12)
const SIGN_UP_LIMIT = { bucket: 'sign-up', limit: 5, windowMs: FIFTEEN_MINUTES }
// ADR-024: the refresh is limited per IP too; generous, since a clinic's computers may share one IP and each
// tab refreshes about every 15 minutes
const REFRESH_LIMIT = { bucket: 'refresh', limit: 120, windowMs: FIFTEEN_MINUTES }
const FORGOT_PASSWORD_LIMIT = { bucket: 'forgot-password', limit: 5, windowMs: FIFTEEN_MINUTES }

@Controller('auth')
export class AuthController {
  constructor(
    private readonly signUpService: SignUpService,
    private readonly sessions: SessionService,
    private readonly passwordReset: PasswordResetService,
  ) {}

  @Public()
  @Post('sign-up')
  @RateLimit(SIGN_UP_LIMIT)
  signUp(@Body(new SchemaValidationPipe((body) => validate(signUpSchema, body))) body: SignUpData) {
    return this.signUpService.signUp(body)
  }

  @Public()
  @Post('confirm-email')
  @HttpCode(HttpStatus.OK)
  confirmEmail(@Body() body: unknown) {
    const parsed = validate(confirmEmailSchema, body)
    // A malformed token is just a link that is not valid (AC-6)
    return this.signUpService.confirmEmail(parsed.success ? parsed.data.token : '')
  }

  @Public()
  @Post('resend-confirmation')
  @HttpCode(HttpStatus.OK)
  @RateLimit(SIGN_UP_LIMIT)
  resendConfirmation(
    @Body(new SchemaValidationPipe((body) => validate(emailOnlySchema, body))) body: EmailOnlyInput,
  ) {
    return this.signUpService.resendConfirmation(body.email)
  }

  @Public()
  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  async signIn(
    @Body(new SchemaValidationPipe((body) => validate(signInSchema, body))) body: { email: string; password: string },
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    return withCookie(response, await this.sessions.signIn(body.email, body.password, ip))
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @RateLimit(REFRESH_LIMIT)
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    try {
      return withCookie(response, await this.sessions.refresh(readRefreshCookie(request)))
    } catch (error) {
      // Only an ended session loses the cookie; a passing failure of the server keeps it
      if (error instanceof UnauthorizedException) clearRefreshCookie(response)
      throw error
    }
  }

  @Public()
  @Post('sign-out')
  @HttpCode(HttpStatus.NO_CONTENT)
  async signOut(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.sessions.signOut(readRefreshCookie(request))
    clearRefreshCookie(response)
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @RateLimit(FORGOT_PASSWORD_LIMIT)
  forgotPassword(@Body(new SchemaValidationPipe((body) => validate(emailOnlySchema, body))) body: EmailOnlyInput) {
    return this.passwordReset.forgotPassword(body.email)
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body() body: unknown) {
    const parsed = validate(resetPasswordSchema, body)
    if (parsed.success) return this.passwordReset.resetPassword(parsed.data.token, parsed.data.password)
    // A body without a token is a link that is not valid (AC-7); otherwise the fields to fix (AC-8)
    if (parsed.fields.token) {
      throw new BadRequestException({ result: 'invalid', message: PASSWORD_RESET_MESSAGES.linkInvalid })
    }
    throw new BadRequestException({ message: AUTH_MESSAGES.invalidData, fields: parsed.fields })
  }

  @For('everyone')
  @Get('me')
  me(@Auth() auth: SessionContext) {
    return this.sessions.me(auth.userId, auth.accountId)
  }
}

function withCookie(response: Response, issued: IssuedSession) {
  setRefreshCookie(response, issued.refreshToken, issued.expires)
  return issued.response
}
