import { Module } from '@nestjs/common'
import { ClinicHomeController } from './clinic-home.controller'
import { RentalPaymentsController } from './rental-payments.controller'
import { RentalPaymentsService } from './rental-payments.service'
import { RentalsController } from './rentals.controller'
import { RentalsService } from './rentals.service'

@Module({
  controllers: [RentalsController, RentalPaymentsController, ClinicHomeController],
  providers: [RentalsService, RentalPaymentsService],
})
export class RentalsModule {}
