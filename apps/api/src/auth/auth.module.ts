import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_GUARD } from '@nestjs/core'
import { JwtModule } from '@nestjs/jwt'
import { AccessTokenGuard } from './access-token.guard'
import { AuthController } from './auth.controller'
import { PasswordChangeService } from './password-change.service'
import { PasswordResetService } from './password-reset.service'
import { SessionCleanupService } from './session-cleanup.service'
import { SessionService } from './session.service'
import { SignInAttempts } from './sign-in-attempts'
import { SignUpService } from './sign-up.service'

export function createJwtOptions(config: ConfigService) {
  // .env.example brings it blank, which getOrThrow accepts: the API would start and fail only at the sign-in
  const secret = config.get<string>('JWT_SECRET')
  if (!secret?.trim()) throw new Error('JWT_SECRET is not set: fill it in as described in .env.example')
  return { secret }
}

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: createJwtOptions,
    }),
  ],
  controllers: [AuthController],
  providers: [
    SignUpService,
    SessionService,
    SessionCleanupService,
    PasswordResetService,
    PasswordChangeService,
    SignInAttempts,
    { provide: APP_GUARD, useClass: AccessTokenGuard },
  ],
  exports: [PasswordChangeService],
})
export class AuthModule {}
