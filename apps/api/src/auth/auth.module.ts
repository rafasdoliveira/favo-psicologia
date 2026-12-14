import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_GUARD } from '@nestjs/core'
import { JwtModule } from '@nestjs/jwt'
import { AccessTokenGuard } from './access-token.guard'
import { AuthController } from './auth.controller'
import { PasswordResetService } from './password-reset.service'
import { SessionService } from './session.service'
import { SignInAttempts } from './sign-in-attempts'
import { SignUpService } from './sign-up.service'

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }),
    }),
  ],
  controllers: [AuthController],
  providers: [SignUpService, SessionService, PasswordResetService, SignInAttempts, { provide: APP_GUARD, useClass: AccessTokenGuard }],
})
export class AuthModule {}
