import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { AccountsModule } from './accounts/accounts.module'
import { AuthModule } from './auth/auth.module'
import { BillingModule } from './billing/billing.module'
import { CareModule } from './care/care.module'
import { DocumentsModule } from './documents/documents.module'
import { HomeModule } from './home/home.module'
import { ClinicsModule } from './clinics/clinics.module'
import { CommonModule } from './common/common.module'
import { HealthModule } from './health/health.module'
import { MailModule } from './mail/mail.module'
import { AppointmentsModule } from './appointments/appointments.module'
import { PatientsModule } from './patients/patients.module'
import { RecordsModule } from './records/records.module'
import { PlatformAdminModule } from './platform-admin/platform-admin.module'
import { PrismaModule } from './prisma/prisma.module'
import { RemindersModule } from './reminders/reminders.module'
import { RentalsModule } from './rentals/rentals.module'
import { StorageModule } from './storage/storage.module'
import { SupportModule } from './support/support.module'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    CommonModule,
    MailModule,
    StorageModule,
    HealthModule,
    AuthModule,
    AccountsModule,
    PatientsModule,
    AppointmentsModule,
    BillingModule,
    HomeModule,
    RecordsModule,
    RemindersModule,
    CareModule,
    DocumentsModule,
    ClinicsModule,
    RentalsModule,
    SupportModule,
    PlatformAdminModule,
  ],
})
export class AppModule {}
