import { Module, OnModuleInit } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';
import { Room, RoomSchema } from './entities/room.entity';
import { StaffUser, StaffUserSchema } from '../users/entities/user.entity';
import { BedAssignmentHistory, BedAssignmentHistorySchema } from './entities/bed-assignment-history.entity';
import { Client, ClientSchema } from '../clients/entities/client.entity';
import { Facility, FacilitySchema } from '../facilities/entities/facility.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Room.name, schema: RoomSchema },
      { name: StaffUser.name, schema: StaffUserSchema },
      { name: BedAssignmentHistory.name, schema: BedAssignmentHistorySchema },
      { name: Client.name, schema: ClientSchema },
      { name: Facility.name, schema: FacilitySchema },
    ]),
  ],
  controllers: [RoomsController],
  providers: [RoomsService],
  exports: [RoomsService],
})
export class RoomsModule implements OnModuleInit {
  constructor(@InjectConnection() private connection: Connection) {}

  async onModuleInit() {
    // Fix indexes on module initialization
    await this.fixRoomIndexes();
  }

  private async fixRoomIndexes() {
    try {
      const collection = this.connection.collection('rooms');
      const indexes = await collection.indexes();

      // Check if old index on roomNumber only exists
      const oldIndex = indexes.find(
        (idx) => idx.name === 'roomNumber_1' && Object.keys(idx.key).length === 1 && idx.key.roomNumber === 1
      );

      if (oldIndex) {
        console.log('⚠️  Found old index on roomNumber only. Dropping it...');
        await collection.dropIndex('roomNumber_1');
        console.log('✅ Dropped old index: roomNumber_1');
      }

      // Check if compound index exists
      const compoundIndex = indexes.find(
        (idx) =>
          idx.name === 'roomNumber_1_facilityId_1' ||
          (idx.key.roomNumber === 1 && idx.key.facilityId === 1)
      );

      if (!compoundIndex) {
        console.log('📝 Creating compound index (roomNumber + facilityId)...');
        await collection.createIndex(
          { roomNumber: 1, facilityId: 1 },
          { unique: true, name: 'roomNumber_1_facilityId_1' }
        );
        console.log('✅ Created compound index: roomNumber_1_facilityId_1');
      } else {
        console.log('✅ Compound index (roomNumber + facilityId) already exists');
      }
    } catch (error: any) {
      // Don't fail startup if index fix fails, just log it
      console.error('⚠️  Warning: Could not automatically fix room indexes:', error.message);
      console.log('💡 You may need to manually fix indexes. Run: node fix-rooms-index.js');
    }
  }
}






