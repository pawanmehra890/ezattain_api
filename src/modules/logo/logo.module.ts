import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LogoService } from './logo.service';
import { LogoController } from './logo.controller';
import { Shelter, ShelterSchema } from '../shelters/entities/shelter.entity';
import { AdminSettings, AdminSettingsSchema } from './entities/admin-settings.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Shelter.name, schema: ShelterSchema },
      { name: AdminSettings.name, schema: AdminSettingsSchema },
    ]),
  ],
  controllers: [LogoController],
  providers: [LogoService],
  exports: [LogoService],
})
export class LogoModule {}
