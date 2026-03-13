import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LogoService } from './logo.service';
import { LogoController } from './logo.controller';
import { Shelter } from '../shelters/entities/shelter.entity';
import { AdminSettings } from './entities/admin-settings.entity';
import { Organisation } from '../organisations/entities/organisation.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Shelter, AdminSettings, Organisation]),
  ],
  controllers: [LogoController],
  providers: [LogoService],
  exports: [LogoService],
})
export class LogoModule { }
