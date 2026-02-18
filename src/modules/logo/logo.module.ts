import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LogoService } from './logo.service';
import { LogoController } from './logo.controller';
import { Facility, FacilitySchema } from '../facilities/entities/facility.entity';
import { AdminSettings, AdminSettingsSchema } from './entities/admin-settings.entity';
import { Organisation, OrganisationSchema } from '../organisations/entities/organisation.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Facility.name, schema: FacilitySchema },
      { name: AdminSettings.name, schema: AdminSettingsSchema },
      { name: Organisation.name, schema: OrganisationSchema },
    ]),
  ],
  controllers: [LogoController],
  providers: [LogoService],
  exports: [LogoService],
})
export class LogoModule { }
