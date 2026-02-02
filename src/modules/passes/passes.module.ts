import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PassesController } from './passes.controller';
import { PassesService } from './passes.service';
import { ClientPass, ClientPassSchema } from './entities/client-pass.entity';
import { Client, ClientSchema } from '../clients/entities/client.entity';
import { Attendance, AttendanceSchema } from '../attendance/entities/attendance.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ClientPass.name, schema: ClientPassSchema },
      { name: Client.name, schema: ClientSchema },
      { name: Attendance.name, schema: AttendanceSchema },
    ]),
  ],
  controllers: [PassesController],
  providers: [PassesService],
  exports: [PassesService],
})
export class PassesModule { }
