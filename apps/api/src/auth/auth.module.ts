import { Module } from '@nestjs/common'
import { AuthController } from './auth.controller'
import { SignUpService } from './sign-up.service'

@Module({
  controllers: [AuthController],
  providers: [SignUpService],
})
export class AuthModule {}
