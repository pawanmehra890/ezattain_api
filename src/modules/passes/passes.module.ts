import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PassesController } from './passes.controller';
import { PassesService } from './passes.service';
import { ClientPass } from './entities/client-pass.entity';
import { Client } from '../clients/entities/client.entity';
import { Attendance } from '../attendance/entities/attendance.entity';
import { Shelter } from '../shelters/entities/shelter.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([ClientPass, Client, Attendance, Shelter]),
  ],
  controllers: [PassesController],
  providers: [PassesService],
  exports: [PassesService],
})
export class PassesModule { }
