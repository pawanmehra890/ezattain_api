import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';
import { Room } from './entities/room.entity';
import { StaffUser } from '../users/entities/user.entity';
import { BedAssignmentHistory } from './entities/bed-assignment-history.entity';
import { Client } from '../clients/entities/client.entity';
import { Shelter } from '../shelters/entities/shelter.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Room, StaffUser, BedAssignmentHistory, Client, Shelter]),
  ],
  controllers: [RoomsController],
  providers: [RoomsService],
  exports: [RoomsService],
})
export class RoomsModule {}
