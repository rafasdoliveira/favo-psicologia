import { Module } from '@nestjs/common'
import { ClinicsModule } from '../clinics/clinics.module'
import { ClinicHomeController } from './clinic-home.controller'
import { MyRentalsService } from './my-rentals.service'
import { RentalPaymentsController } from './rental-payments.controller'
import { RentalPaymentsService } from './rental-payments.service'
import { RentalsController } from './rentals.controller'
import { RentalsService } from './rentals.service'
import { RoomRequestsController } from './room-requests.controller'
import { RoomRequestsService } from './room-requests.service'
import { RoomSearchController } from './room-search.controller'
import { RoomSearchService } from './room-search.service'

@Module({
  imports: [ClinicsModule],
  controllers: [RentalsController, RentalPaymentsController, ClinicHomeController, RoomRequestsController, RoomSearchController],
  providers: [RentalsService, RentalPaymentsService, RoomSearchService, RoomRequestsService, MyRentalsService],
})
export class RentalsModule {}
