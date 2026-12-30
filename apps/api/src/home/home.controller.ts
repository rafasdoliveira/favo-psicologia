import { Controller, Get } from '@nestjs/common'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { HomeService } from './home.service'

@Controller('home')
export class HomeController {
  constructor(private readonly home: HomeService) {}

  @Get()
  get(@Auth() auth: AuthContext) {
    return this.home.get(auth)
  }
}
