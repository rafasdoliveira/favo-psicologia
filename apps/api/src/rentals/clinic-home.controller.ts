import { Controller, Get } from '@nestjs/common'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { Needs } from '../auth/feature.decorator'
import { RentalPaymentsService } from './rental-payments.service'

@Controller('clinic/home')
@Needs('subletsRooms')
export class ClinicHomeController {
  constructor(private readonly payments: RentalPaymentsService) {}

  @Get()
  home(@Auth() auth: AuthContext) {
    return this.payments.home(auth.accountId)
  }
}
