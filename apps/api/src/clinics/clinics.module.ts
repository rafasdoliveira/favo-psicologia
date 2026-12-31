import { Module } from '@nestjs/common'
import { PlacesController } from './places.controller'
import { PlacesService } from './places.service'
import { RentersController } from './renters.controller'
import { RentersService } from './renters.service'
import { RoomsController } from './rooms.controller'
import { RoomsService } from './rooms.service'

@Module({
  controllers: [PlacesController, RoomsController, RentersController],
  providers: [PlacesService, RoomsService, RentersService],
})
export class ClinicsModule {}
