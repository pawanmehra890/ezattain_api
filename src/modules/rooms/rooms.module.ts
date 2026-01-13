import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';
import { Room, RoomSchema } from './entities/room.entity';
import { StaffUser, StaffUserSchema } from '../users/entities/user.entity';
import { BedAssignmentHistory, BedAssignmentHistorySchema } from './entities/bed-assignment-history.entity';
import { Client, ClientSchema } from '../clients/entities/client.entity';
import { Shelter, ShelterSchema } from '../shelters/entities/shelter.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Room.name, schema: RoomSchema },
      { name: StaffUser.name, schema: StaffUserSchema },
      { name: BedAssignmentHistory.name, schema: BedAssignmentHistorySchema },
      { name: Client.name, schema: ClientSchema },
      { name: Shelter.name, schema: ShelterSchema },
    ]),
  ],
  controllers: [RoomsController],
  providers: [RoomsService],
  exports: [RoomsService],
})
export class RoomsModule { }






