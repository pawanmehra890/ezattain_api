import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CheckInCheckOutController } from './check-in-check-out.controller';
import { CheckInCheckOutService } from './check-in-check-out.service';
import { CheckInCheckOut, CheckInCheckOutSchema } from './entities/check-in-check-out.entity';
import { Room, RoomSchema } from '../rooms/entities/room.entity';
import { StaffUser, StaffUserSchema } from '../users/entities/user.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CheckInCheckOut.name, schema: CheckInCheckOutSchema },
      { name: Room.name, schema: RoomSchema },
      { name: StaffUser.name, schema: StaffUserSchema },
    ]),
  ],
  controllers: [CheckInCheckOutController],
  providers: [CheckInCheckOutService],
  exports: [CheckInCheckOutService],
})
export class CheckInCheckOutModule {}

