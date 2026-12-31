import { Module } from '@nestjs/common'
import { PlacesController } from './places.controller'
import { PlacesService } from './places.service'
import { RentalInvitesController } from './rental-invites.controller'
import { RentalInvitesService } from './rental-invites.service'
import { RentersController } from './renters.controller'
import { RentersService } from './renters.service'
import { RoomsController } from './rooms.controller'
import { RoomsService } from './rooms.service'

@Module({
  controllers: [PlacesController, RoomsController, RentersController, RentalInvitesController],
  providers: [PlacesService, RoomsService, RentersService, RentalInvitesService],
})
export class ClinicsModule {}
