import { Injectable, BadRequestException, NotFoundException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as XLSX from 'xlsx';
import { Room, RoomDocument, Bed } from './entities/room.entity';
import { CreateRoomDto } from './dto/create-room.dto';
import { CreateRoomWithBedDto } from './dto/create-room-with-bed.dto';
import { AddBedToRoomDto } from './dto/add-bed-to-room.dto';
import { UpdateBedStatusDto } from './dto/update-bed-status.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';
import { AssignUserToBedDto } from './dto/assign-user-to-bed.dto';
import { StaffUser, StaffUserDocument } from '../users/entities/user.entity';
import { BedAssignmentHistory, BedAssignmentHistoryDocument } from './entities/bed-assignment-history.entity';
import { Client, ClientDocument } from '../clients/entities/client.entity';
import { Facility, FacilityDocument } from '../facilities/entities/facility.entity';

@Injectable()
export class RoomsService {
  private readonly logger = new Logger(RoomsService.name);

  constructor(
    @InjectModel(Room.name) private roomModel: Model<RoomDocument>,
    @InjectModel(StaffUser.name) private userModel: Model<StaffUserDocument>,
    @InjectModel(BedAssignmentHistory.name) private bedAssignmentHistoryModel: Model<BedAssignmentHistoryDocument>,
    @InjectModel(Client.name) private clientModel: Model<ClientDocument>,
    @InjectModel(Facility.name) private facilityModel: Model<FacilityDocument>,
  ) { }

  // Parse Base64 Excel file and process rooms
  async uploadExcel(uploadExcelDto: UploadExcelDto, facilityId: string) {
    if (!facilityId) {
      throw new BadRequestException('Facility ID is required for bulk upload');
    }
    try {
      // Convert Base64 to buffer - handle different Base64 formats
      let base64Data = uploadExcelDto.file;

      // Remove data URL prefix if present
      if (base64Data.includes(',')) {
        base64Data = base64Data.split(',')[1];
      } else {
        // Remove any data URL prefixes
        base64Data = base64Data.replace(
          /^data:application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet;base64,/,
          '',
        );
        base64Data = base64Data.replace(
          /^data:application\/vnd\.ms-excel;base64,/,
          '',
        );
        base64Data = base64Data.replace(/^data:.*;base64,/, '');
      }

      const buffer = Buffer.from(base64Data, 'base64');

      // Parse Excel file
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];

      // Convert to JSON
      const data = XLSX.utils.sheet_to_json(worksheet);

      if (!data || data.length === 0) {
        throw new BadRequestException('Excel file is empty');
      }

      // Process each row
      const results = {
        created: 0,
        updated: 0,
        errors: [] as string[],
      };

      // Group rows by room (roomNumber + floor)
      const roomMap = new Map<string, { roomNumber: string; floor: number; beds: Bed[] }>();

      for (let i = 0; i < data.length; i++) {
        const row = data[i] as any;
        const rowNumber = i + 2; // +2 because Excel rows start at 1 and we have header

        try {
          // Map Excel columns to our schema - try multiple column name variations
          const roomNumber = this.getFieldValue(row, ['Room Number', 'roomNumber', 'RoomNumber', 'room_number', 'Room_Number']);
          const floorStr = this.getFieldValue(row, ['Floor', 'floor']);
          const bedNumber = this.getFieldValue(row, ['Bed Number', 'bedNumber', 'BedNumber', 'bed_number', 'Bed_Number']);
          const statusStr = this.getFieldValue(row, ['Status', 'status', 'Bed Status', 'bedStatus', 'bed_status', 'Is Active', 'isActive', 'IsActive', 'is_active', 'Is_Active', 'Active', 'active']);

          // Debug: Log row data to see what Excel is parsing
          console.log(`Row ${rowNumber} data:`, JSON.stringify(row));

          // Validate required fields
          if (!roomNumber || !floorStr) {
            results.errors.push(`Row ${rowNumber}: Missing required fields (Room Number and Floor are required)`);
            continue;
          }

          // Convert floor to number
          const floor = parseInt(floorStr, 10);
          if (isNaN(floor)) {
            results.errors.push(`Row ${rowNumber}: Invalid floor number`);
            continue;
          }

          // Create room key (roomNumber + floor)
          const roomKey = `${roomNumber}_${floor}`;

          // Initialize room if not exists
          if (!roomMap.has(roomKey)) {
            roomMap.set(roomKey, {
              roomNumber: roomNumber,
              floor: floor,
              beds: [],
            });
          }

          const roomData = roomMap.get(roomKey)!;

          // Process bed if bed number is provided
          if (bedNumber && bedNumber.trim() !== '') {
            // Parse status (accepts "vacant", "out of order", "outoforder", or old values true/false/1/0)
            let status = 'vacant'; // default
            if (statusStr !== undefined && statusStr !== null && statusStr !== '') {
              const statusLower = String(statusStr).toLowerCase().trim();
              if (statusLower === 'out of order' || statusLower === 'outoforder' || statusLower === 'out_of_order' || statusLower === 'false' || statusLower === '0' || statusLower === 'no') {
                status = 'out of order';
              } else if (statusLower === 'vacant' || statusLower === 'true' || statusLower === '1' || statusLower === 'yes') {
                status = 'vacant';
              } else {
                status = 'vacant'; // default to vacant if unknown value
              }
            }

            // Check for duplicate bed number in this room
            const existingBed = roomData.beds.find(b => b.bedNumber === bedNumber);
            if (!existingBed) {
              roomData.beds.push({
                bedNumber: bedNumber.trim(),
                status: status,
              });
              console.log(`Added bed ${bedNumber} to room ${roomNumber} with status ${status}`);
            } else {
              // Update existing bed status
              existingBed.status = status;
              console.log(`Updated bed ${bedNumber} status in room ${roomNumber} to ${status}`);
            }
          } else {
            console.log(`Row ${rowNumber}: No bed number provided, skipping bed`);
          }
        } catch (error) {
          results.errors.push(`Row ${rowNumber}: ${error.message || 'Unknown error'}`);
          console.error(`Error processing row ${rowNumber}:`, error);
        }
      }

      // Process all rooms
      for (const [roomKey, roomData] of roomMap.entries()) {
        try {
          console.log(`Processing room ${roomData.roomNumber}, floor ${roomData.floor}, beds: ${roomData.beds.length}`);
          console.log(`Beds data:`, JSON.stringify(roomData.beds));

          // Check if room exists (within same facility)
          const existingRoom = await this.roomModel.findOne({
            roomNumber: roomData.roomNumber,
            floor: roomData.floor,
            facilityId: facilityId,
          });

          if (existingRoom) {
            console.log(`Room ${roomData.roomNumber} exists, merging beds`);
            // Merge beds with existing room
            const existingBedNumbers = new Set(existingRoom.beds.map(b => b.bedNumber));

            // Update existing beds and add new ones
            for (const newBed of roomData.beds) {
              const existingBedIndex = existingRoom.beds.findIndex(b => b.bedNumber === newBed.bedNumber);
              if (existingBedIndex !== -1) {
                // Update existing bed
                existingRoom.beds[existingBedIndex].status = newBed.status;
                console.log(`Updated bed ${newBed.bedNumber} in existing room`);
              } else {
                // Add new bed
                existingRoom.beds.push(newBed);
                console.log(`Added bed ${newBed.bedNumber} to existing room`);
              }
            }

            await existingRoom.save();
            console.log(`Saved room ${roomData.roomNumber} with ${existingRoom.beds.length} beds`);
            results.updated++;
          } else {
            // Create new room with beds
            console.log(`Creating new room ${roomData.roomNumber} with ${roomData.beds.length} beds`);
            const newRoom = await this.roomModel.create({
              roomNumber: roomData.roomNumber,
              floor: roomData.floor,
              beds: roomData.beds,
              facilityId: facilityId, // Set facilityId from token
            });
            console.log(`Created room ${roomData.roomNumber} with ${newRoom.beds.length} beds`);
            results.created++;
          }
        } catch (error) {
          results.errors.push(`Error processing room ${roomData.roomNumber}: ${error.message}`);
          console.error(`Error processing room ${roomData.roomNumber}:`, error);
        }
      }

      return {
        message: 'Excel file processed successfully',
        results,
      };
    } catch (error) {
      throw new BadRequestException(`Failed to process Excel file: ${error.message}`);
    }
  }

  // Helper method to get field value from multiple possible column names
  private getFieldValue(row: any, possibleKeys: string[]): string | undefined {
    // First try exact matches
    for (const key of possibleKeys) {
      if (row[key] !== undefined && row[key] !== null && row[key] !== '') {
        return String(row[key]).trim();
      }
    }

    // Then try case-insensitive matches
    const rowKeys = Object.keys(row);
    for (const key of possibleKeys) {
      const lowerKey = key.toLowerCase();
      for (const rowKey of rowKeys) {
        if (rowKey.toLowerCase() === lowerKey) {
          if (row[rowKey] !== undefined && row[rowKey] !== null && row[rowKey] !== '') {
            return String(row[rowKey]).trim();
          }
        }
      }
    }

    return undefined;
  }

  // Get all rooms (with beds) - optional facilityId filter for admin
  async findAll(facilityId?: string, roomNumber?: string, status?: string, includeFacilityName: boolean = false) {
    // Build base query - exclude deleted rooms (where deletedAt doesn't exist or is null)
    const baseQuery: any = {
      $or: [
        { deletedAt: { $exists: false } },
        { deletedAt: null }
      ]
    };

    const query: any = { ...baseQuery };
    if (facilityId) {
      query.facilityId = facilityId; // Filter by facility if provided
    }
    if (roomNumber) {
      // Filter by room number (case-insensitive partial match)
      query.roomNumber = { $regex: roomNumber, $options: 'i' };
    }

    const rooms = await this.roomModel.find(query).sort({ createdAt: -1 }).lean().exec(); // Sort by newest first

    // Format rooms with bed status and apply status filter
    let formattedRooms = rooms.map(room => {
      const bedsWithStatus = room.beds.map(bed => {
        // Return bed status as-is from database (don't override based on assignedUserId)
        const bedStatus = bed.status || 'vacant';

        return {
          bedNumber: bed.bedNumber,
          status: bedStatus,
          assignedUserId: bed.assignedUserId || null,
          assignedClientName: bed.assignedClientName || null,
        };
      });

      // Convert facilityId to string if it exists (handle both ObjectId and string formats)
      let facilityIdStr: string | null = null;
      if (room.facilityId) {
        if (typeof room.facilityId === 'string') {
          facilityIdStr = room.facilityId;
        } else if (room.facilityId.toString) {
          facilityIdStr = room.facilityId.toString();
        } else {
          facilityIdStr = String(room.facilityId);
        }
      }

      return {
        _id: room._id,
        roomNumber: room.roomNumber,
        floor: room.floor,
        facilityId: facilityIdStr,
        beds: bedsWithStatus,
        createdAt: (room as any).createdAt,
        updatedAt: (room as any).updatedAt,
      };
    });

    // Apply status filter on beds
    if (status) {
      const statusLower = status.toLowerCase();
      formattedRooms = formattedRooms.map(room => {
        let filteredBeds = room.beds;

        if (statusLower === 'vacant') {
          filteredBeds = room.beds.filter(bed => bed.status === 'vacant');
        } else if (statusLower === 'out of order' || statusLower === 'outoforder') {
          filteredBeds = room.beds.filter(bed => bed.status === 'out of order');
        } else if (statusLower === 'occupied') {
          filteredBeds = room.beds.filter(bed => bed.status === 'occupied');
        }

        return {
          ...room,
          beds: filteredBeds,
        };
      }).filter(room => room.beds.length > 0); // Remove rooms with no beds after filtering
    }

    // Enrich with facility name if requested (for admin users)
    if (includeFacilityName) {
      return this.enrichWithFacilityName(formattedRooms);
    }

    return formattedRooms;
  }

  // Get all rooms for a facility
  async findByFacility(facilityId: string, roomNumber?: string, status?: string) {
    if (!facilityId) {
      this.logger.warn('findByFacility called with empty facilityId');
      return [];
    }

    // Handle both ObjectId string and regular string formats
    let facilityObjectId: Types.ObjectId | string;
    if (Types.ObjectId.isValid(facilityId)) {
      facilityObjectId = new Types.ObjectId(facilityId);
    } else {
      facilityObjectId = facilityId;
    }

    // Build query - exclude deleted rooms (where deletedAt doesn't exist or is null)
    const queryConditions: any[] = [
      { facilityId: facilityObjectId },
      {
        $or: [
          { deletedAt: { $exists: false } },
          { deletedAt: null }
        ]
      }
    ];

    if (roomNumber) {
      // Filter by room number (case-insensitive partial match)
      queryConditions.push({ roomNumber: { $regex: roomNumber, $options: 'i' } });
    }

    const query: any = queryConditions.length > 1 ? { $and: queryConditions } : queryConditions[0];

    // Query rooms - try with ObjectId first, then with string if needed
    let rooms = await this.roomModel.find(query).sort({ createdAt: -1 }).lean().exec(); // Sort by newest first

    // If no rooms found and facilityId is a valid ObjectId string, try querying with string format
    if (rooms.length === 0 && Types.ObjectId.isValid(facilityId)) {
      this.logger.debug(`No rooms found with ObjectId format, trying string format for facilityId: ${facilityId}`);
      const fallbackQuery: any = {
        $and: [
          {
            $or: [
              { facilityId: facilityId },
              { facilityId: new Types.ObjectId(facilityId) }
            ]
          },
          {
            $or: [
              { deletedAt: { $exists: false } },
              { deletedAt: null }
            ]
          }
        ]
      };
      if (roomNumber) {
        fallbackQuery.roomNumber = { $regex: roomNumber, $options: 'i' };
      }
      rooms = await this.roomModel.find(fallbackQuery as any).sort({ createdAt: -1 }).lean().exec(); // Sort by newest first
    }

    this.logger.log(`Found ${rooms.length} rooms for facilityId: ${facilityId}`);

    // Format rooms with bed status and apply status filter
    let formattedRooms = rooms.map(room => {
      const bedsWithStatus = room.beds.map(bed => {
        // Return bed status as-is from database (don't override based on assignedUserId)
        const bedStatus = bed.status || 'vacant';

        return {
          bedNumber: bed.bedNumber,
          status: bedStatus,
          assignedUserId: bed.assignedUserId || null,
          assignedClientName: bed.assignedClientName || null,
        };
      });

      // Convert facilityId to string if it exists (handle both ObjectId and string formats)
      let facilityIdStr: string | null = null;
      if (room.facilityId) {
        if (typeof room.facilityId === 'string') {
          facilityIdStr = room.facilityId;
        } else if (room.facilityId.toString) {
          facilityIdStr = room.facilityId.toString();
        } else {
          facilityIdStr = String(room.facilityId);
        }
      } else {
        this.logger.warn(`Room ${room.roomNumber} (${room._id}) has no facilityId`);
      }

      return {
        _id: room._id,
        roomNumber: room.roomNumber,
        floor: room.floor,
        facilityId: facilityIdStr,
        beds: bedsWithStatus,
        createdAt: (room as any).createdAt,
        updatedAt: (room as any).updatedAt,
      };
    });

    // Apply status filter on beds
    if (status) {
      const statusLower = status.toLowerCase();
      formattedRooms = formattedRooms.map(room => {
        let filteredBeds = room.beds;

        if (statusLower === 'vacant') {
          filteredBeds = room.beds.filter(bed => bed.status === 'vacant');
        } else if (statusLower === 'out of order' || statusLower === 'outoforder') {
          filteredBeds = room.beds.filter(bed => bed.status === 'out of order');
        } else if (statusLower === 'occupied') {
          filteredBeds = room.beds.filter(bed => bed.status === 'occupied');
        }

        return {
          ...room,
          beds: filteredBeds,
        };
      }).filter(room => room.beds.length > 0); // Remove rooms with no beds after filtering
    }

    return formattedRooms;
  }

  // Get room by room number (within facility)
  async findByRoomNumber(roomNumber: string, facilityId?: string) {
    const query: any = {
      roomNumber,
      deletedAt: { $exists: false } // Exclude deleted rooms
    };
    if (facilityId) {
      query.facilityId = facilityId; // Filter by facility if provided
    }
    return this.roomModel.findOne(query).exec();
  }

  // Create a single room
  async create(createRoomDto: CreateRoomDto, facilityId: string) {
    if (!facilityId) {
      throw new BadRequestException('Facility ID is required to create a room');
    }

    // Check if room number already exists within the same facility
    const existing = await this.roomModel.findOne({
      roomNumber: createRoomDto.roomNumber,
      facilityId: facilityId,
    });

    if (existing) {
      // Update existing
      return this.roomModel.findByIdAndUpdate(existing._id, createRoomDto, {
        new: true,
      });
    }

    // Create new with facilityId
    return this.roomModel.create({
      ...createRoomDto,
      facilityId: facilityId,
    });
  }

  // Update room
  async update(id: string, updateData: Partial<CreateRoomDto>, facilityId?: string) {
    const query: any = { _id: id };
    if (facilityId) {
      query.facilityId = facilityId; // Filter by facility if provided
    }

    const updatedRoom = await this.roomModel.findOneAndUpdate(query, updateData, { new: true }).exec();
    if (!updatedRoom) {
      throw new NotFoundException(`Room with ID ${id} not found${facilityId ? ' in this facility' : ''}`);
    }
    return updatedRoom;
  }

  // Delete room
  async remove(id: string, facilityId?: string) {
    const query: any = { _id: id };
    if (facilityId) {
      query.facilityId = facilityId; // Filter by facility if provided
    }

    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${id} not found`);
    }
    await this.roomModel.findByIdAndDelete(id).exec();
    return {
      status: 'success',
      message: `Room ${room.roomNumber} deleted successfully`,
    };
  }

  // Delete individual bed - Check if active first
  async deleteBed(roomId: string, bedNumber: string, facilityId?: string) {
    if (!Types.ObjectId.isValid(roomId)) {
      throw new BadRequestException('Invalid room ID');
    }

    // First, find the room by ID (exclude deleted rooms)
    const roomObjectId = new Types.ObjectId(roomId);
    let room = await this.roomModel.findOne({
      _id: roomObjectId,
      deletedAt: { $exists: false } // Exclude deleted rooms
    }).exec();

    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found`);
    }

    // If facilityId is provided, verify it matches (handle both ObjectId and string formats)
    if (facilityId) {
      const roomFacilityId = room.facilityId?.toString();
      const filterFacilityId = facilityId.toString();
      if (roomFacilityId !== filterFacilityId) {
        throw new NotFoundException(`Room with ID ${roomId} not found for this facility`);
      }
    }

    // Find the bed
    const bed = room.beds.find(b => b.bedNumber === bedNumber);
    if (!bed) {
      throw new NotFoundException(`Bed with number ${bedNumber} not found in room ${room.roomNumber}`);
    }

    // Check if bed is occupied - cannot delete if assigned to a user
    if (bed.assignedUserId) {
      throw new BadRequestException({
        message: `Cannot delete bed ${bedNumber} because it is currently occupied. Please unassign the user first.`,
      });
    }

    // Allow deletion if bed is vacant or out of order
    if (bed.status !== 'out of order' && bed.status !== 'vacant') {
      throw new BadRequestException({
        message: `Cannot delete bed ${bedNumber}. Bed must be either "vacant" or "out of order" to be deleted.`,
      });
    }

    // Remove bed from array
    room.beds = room.beds.filter(b => b.bedNumber !== bedNumber);
    await room.save();

    return {
      status: 'success',
      message: `Bed ${bedNumber} deleted successfully from room ${room.roomNumber}`,
      room: room,
    };
  }

  // Delete room (group delete) - Check if any bed is active first
  async deleteRoom(roomId: string, facilityId?: string) {
    const query: any = {
      _id: roomId,
      deletedAt: { $exists: false } // Only find non-deleted rooms
    };
    if (facilityId) {
      query.facilityId = facilityId;
    }
    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found`);
    }

    // Check if any bed in the room is active
    const activeBeds = room.beds.filter(b => b.status !== 'out of order');
    if (activeBeds.length > 0) {
      const activeBedNumbers = activeBeds.map(b => b.bedNumber).join(', ');
      throw new BadRequestException({
        message: `Cannot delete room ${room.roomNumber} because it has ${activeBeds.length} active bed(s): ${activeBedNumbers}. Please deactivate all beds first.`,
      });
    }

    // Soft delete: Set deletedAt timestamp instead of actually deleting
    room.deletedAt = new Date();
    await room.save();

    return {
      status: 'success',
      message: `Room ${room.roomNumber} deleted successfully`,
      deletedRoom: {
        roomNumber: room.roomNumber,
        floor: room.floor,
        totalBeds: room.beds.length,
      },
    };
  }

  // API 1: Create room with bed(s) - Updates if room already exists
  async createRoomWithBed(createRoomWithBedDto: CreateRoomWithBedDto, facilityId: string) {
    if (!facilityId) {
      throw new BadRequestException('Facility ID is required to create a room');
    }

    // Validate beds array
    if (!createRoomWithBedDto.beds || !Array.isArray(createRoomWithBedDto.beds) || createRoomWithBedDto.beds.length === 0) {
      throw new BadRequestException('At least one bed is required to create a room');
    }

    // Convert facilityId to ObjectId if it's a string
    const facilityObjectId = Types.ObjectId.isValid(facilityId) ? new Types.ObjectId(facilityId) : facilityId;

    // Check if room number already exists within the same facility
    const existing = await this.roomModel.findOne({
      roomNumber: createRoomWithBedDto.roomNumber,
      facilityId: facilityObjectId,
    });

    // Prepare beds array with default status = 'vacant' if not provided
    const beds: Bed[] = createRoomWithBedDto.beds.map(bed => ({
      bedNumber: bed.bedNumber,
      status: bed.status || 'vacant',
    }));

    // Check for duplicate bed numbers in the new beds array
    const bedNumbers = beds.map(b => b.bedNumber);
    const uniqueBedNumbers = new Set(bedNumbers);
    if (bedNumbers.length !== uniqueBedNumbers.size) {
      throw new BadRequestException('Duplicate bed numbers are not allowed');
    }

    if (existing) {
      // Update existing room
      // Merge existing beds with new beds (avoid duplicates)
      const existingBedNumbers = new Set(existing.beds.map(b => b.bedNumber));
      const newBedsToAdd: Bed[] = [];
      const bedsToUpdate: Bed[] = [];

      for (const newBed of beds) {
        if (existingBedNumbers.has(newBed.bedNumber)) {
          // Bed exists, update it
          bedsToUpdate.push(newBed);
        } else {
          // New bed, add it
          newBedsToAdd.push(newBed);
        }
      }

      // Update existing beds
      for (const bedToUpdate of bedsToUpdate) {
        const existingBedIndex = existing.beds.findIndex(b => b.bedNumber === bedToUpdate.bedNumber);
        if (existingBedIndex !== -1) {
          existing.beds[existingBedIndex].status = bedToUpdate.status;
        }
      }

      // Add new beds
      existing.beds.push(...newBedsToAdd);

      // Update room details
      existing.floor = createRoomWithBedDto.floor;

      await existing.save();
      return existing;
    }

    // Create new room
    const roomData = {
      roomNumber: createRoomWithBedDto.roomNumber,
      floor: createRoomWithBedDto.floor,
      beds: beds,
      facilityId: facilityObjectId, // Set facilityId from token
    };

    try {
      return await this.roomModel.create(roomData);
    } catch (error: any) {
      // Handle MongoDB duplicate key error
      if (error.code === 11000) {
        // Check if it's a duplicate room number in the same facility
        if (error.keyPattern && error.keyPattern.roomNumber && error.keyPattern.facilityId) {
          throw new BadRequestException(
            `Room number "${createRoomWithBedDto.roomNumber}" already exists in this facility. Please use a different room number or update the existing room.`
          );
        } else if (error.keyPattern && error.keyPattern.roomNumber && !error.keyPattern.facilityId) {
          // Old index issue - roomNumber only (should be compound with facilityId)
          this.logger.error(
            `❌ Database Index Issue Detected: There is an old index on 'roomNumber' only. ` +
            `This prevents different facilities from using the same room number. ` +
            `Please run the fix script: node fix-rooms-index.js`
          );
          throw new BadRequestException(
            `Room number "${createRoomWithBedDto.roomNumber}" already exists in the database. ` +
            `The database has an incorrect index that prevents different facilities from using the same room number. ` +
            `Please run the fix script: node fix-rooms-index.js to fix this issue. ` +
            `After fixing, you will be able to create room "${createRoomWithBedDto.roomNumber}" for your facility.`
          );
        }
      }
      // Re-throw other errors
      this.logger.error(`Error creating room: ${error.message}`, error.stack);
      throw error;
    }
  }

  // API 2: Add bed(s) to existing room
  async addBedToRoom(roomId: string, addBedToRoomDto: AddBedToRoomDto, facilityId?: string) {
    const query: any = {
      _id: roomId,
      deletedAt: { $exists: false } // Exclude deleted rooms
    };
    if (facilityId) {
      query.facilityId = facilityId;
    }
    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found`);
    }

    // Check if bed number already exists in this room
    const existingBed = room.beds.find(bed => bed.bedNumber === addBedToRoomDto.bedNumber);
    if (existingBed) {
      throw new BadRequestException(`Bed with number ${addBedToRoomDto.bedNumber} already exists in this room`);
    }

    // Add new bed
    const newBed: Bed = {
      bedNumber: addBedToRoomDto.bedNumber,
      status: addBedToRoomDto.status || 'vacant',
    };

    room.beds.push(newBed);
    await room.save();

    return room;
  }

  // API 3: Update bed status (active/inactive)
  async updateBedStatus(roomId: string, updateBedStatusDto: UpdateBedStatusDto, facilityId?: string) {
    // Convert roomId to ObjectId if valid
    if (!Types.ObjectId.isValid(roomId)) {
      throw new BadRequestException(`Invalid room ID: ${roomId}`);
    }

    // Build query - exclude deleted rooms
    const queryConditions: any[] = [
      { _id: new Types.ObjectId(roomId) },
      // Exclude deleted rooms (where deletedAt doesn't exist or is null)
      {
        $or: [
          { deletedAt: { $exists: false } },
          { deletedAt: null }
        ]
      }
    ];

    if (facilityId) {
      // Convert facilityId to ObjectId for proper query matching
      if (Types.ObjectId.isValid(facilityId)) {
        queryConditions.push({ facilityId: new Types.ObjectId(facilityId) });
      } else {
        queryConditions.push({ facilityId: facilityId });
      }
    }

    const query = { $and: queryConditions };

    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found${facilityId ? ' in this facility' : ''}`);
    }

    // Find the bed
    const bed = room.beds.find(b => b.bedNumber === updateBedStatusDto.bedNumber);
    if (!bed) {
      throw new NotFoundException(`Bed with number ${updateBedStatusDto.bedNumber} not found in this room`);
    }

    // Update bed status
    bed.status = updateBedStatusDto.status;
    await room.save();

    return room;
  }

  // API 4: Assign user to bed
  async assignUserToBed(roomId: string, bedNumber: string, assignUserToBedDto: AssignUserToBedDto, facilityId?: string) {
    const query: any = { _id: roomId };
    if (facilityId) {
      // Convert facilityId to ObjectId for proper query matching
      if (Types.ObjectId.isValid(facilityId)) {
        query.facilityId = new Types.ObjectId(facilityId);
      } else {
        query.facilityId = facilityId;
      }
    }
    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found${facilityId ? ' in this facility' : ''}`);
    }

    // Find the bed
    const bed = room.beds.find(b => b.bedNumber === bedNumber);
    if (!bed) {
      throw new NotFoundException(`Bed with number ${bedNumber} not found in this room`);
    }

    // Check if bed is out of order
    if (bed.status === 'out of order') {
      throw new BadRequestException({
        message: `Cannot assign user to bed ${bedNumber} because it is out of order. Please set the bed status to vacant first.`,
      });
    }

    // Verify user exists
    const user = await this.userModel.findOne({ enrollId: assignUserToBedDto.enrollId.toString() }).exec();
    if (!user) {
      throw new NotFoundException(`User with enrollId ${assignUserToBedDto.enrollId} not found`);
    }

    // Check if user is already assigned to another bed
    const allRooms = await this.roomModel.find().exec();
    let previousAssignment: { roomId: string; roomNumber: string; bedNumber: string } | null = null;
    for (const r of allRooms) {
      const existingBed = r.beds.find(b => b.assignedUserId === assignUserToBedDto.enrollId);
      if (existingBed) {
        previousAssignment = {
          roomId: r._id.toString(),
          roomNumber: r.roomNumber,
          bedNumber: existingBed.bedNumber,
        };
        throw new BadRequestException({
          message: `User with enrollId ${assignUserToBedDto.enrollId} is already assigned to bed ${existingBed.bedNumber} in room ${r.roomNumber}. Please unassign them first.`,
        });
      }
    }

    // Check if bed is already assigned to someone else
    if (bed.assignedUserId && bed.assignedUserId !== assignUserToBedDto.enrollId) {
      // Create history record for unassignment of previous user
      const previousEnrollId = bed.assignedUserId;
      const facilityObjectId = Types.ObjectId.isValid(facilityId || '')
        ? new Types.ObjectId(facilityId)
        : (room.facilityId || facilityId);

      await this.bedAssignmentHistoryModel.create({
        roomId: room._id,
        roomNumber: room.roomNumber,
        bedNumber: bedNumber,
        enrollId: previousEnrollId,
        action: 'unassigned',
        facilityId: facilityObjectId,
      });
    }

    // Assign user to bed
    bed.assignedUserId = assignUserToBedDto.enrollId;
    if (assignUserToBedDto.clientName) {
      bed.assignedClientName = assignUserToBedDto.clientName;
    } else {
      bed.assignedClientName = undefined;
    }

    // Mark the beds array as modified to ensure Mongoose saves the subdocument changes
    room.markModified('beds');
    await room.save();

    this.logger.log(`Assigned user ${assignUserToBedDto.enrollId} to bed ${bedNumber} with clientName: ${assignUserToBedDto.clientName || 'N/A'}`);

    // Create history record for new assignment
    const facilityObjectId = Types.ObjectId.isValid(facilityId || '')
      ? new Types.ObjectId(facilityId)
      : (room.facilityId || facilityId);

    await this.bedAssignmentHistoryModel.create({
      roomId: room._id,
      roomNumber: room.roomNumber,
      bedNumber: bedNumber,
      enrollId: assignUserToBedDto.enrollId,
      clientName: assignUserToBedDto.clientName || undefined,
      action: 'assigned',
      facilityId: facilityObjectId,
    });

    // Return room with user details
    const updatedRoom = await this.roomModel.findById(roomId).exec();
    if (!updatedRoom) {
      throw new NotFoundException(`Room with ID ${roomId} not found after update`);
    }
    return this.formatRoomWithUserDetails(updatedRoom);
  }

  // API 5: Unassign user from bed
  async unassignUserFromBed(roomId: string, bedNumber: string, facilityId?: string) {
    const query: any = { _id: roomId };
    if (facilityId) {
      // Convert facilityId to ObjectId for proper query matching
      if (Types.ObjectId.isValid(facilityId)) {
        query.facilityId = new Types.ObjectId(facilityId);
      } else {
        query.facilityId = facilityId;
      }
    }
    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found${facilityId ? ' in this facility' : ''}`);
    }

    // Find the bed
    const bed = room.beds.find(b => b.bedNumber === bedNumber);
    if (!bed) {
      throw new NotFoundException(`Bed with number ${bedNumber} not found in this room`);
    }

    if (!bed.assignedUserId) {
      throw new BadRequestException({
        message: `Bed ${bedNumber} is not assigned to any user.`,
      });
    }

    // Get the enrollId before unassigning
    const enrollId = bed.assignedUserId;

    // Unassign user from bed
    bed.assignedUserId = undefined;
    bed.assignedClientName = undefined;
    await room.save();

    // Create history record for unassignment
    const facilityObjectId = Types.ObjectId.isValid(facilityId || '')
      ? new Types.ObjectId(facilityId)
      : (room.facilityId || facilityId);

    await this.bedAssignmentHistoryModel.create({
      roomId: room._id,
      roomNumber: room.roomNumber,
      bedNumber: bedNumber,
      enrollId: enrollId,
      action: 'unassigned',
      facilityId: facilityObjectId,
    });

    return room;
  }

  // API 6: Get all bed assignments with user details
  async getAllBedAssignments(facilityId?: string) {
    const query: any = {
      deletedAt: { $exists: false } // Exclude deleted rooms
    };
    if (facilityId) {
      query.facilityId = facilityId; // Filter by facility if provided
    }
    const rooms = await this.roomModel.find(query).exec();
    const assignments: Array<{
      roomId: string;
      roomNumber: string;
      floor: number;
      bedNumber: string;
      status: string;
      assignedUser: {
        enrollId: string | undefined;
        staffNumber: string | undefined;
        name: string;
        departmentId: number | undefined;
        email: string | undefined;
        phone: string | undefined;
      } | null;
    }> = [];

    for (const room of rooms) {
      for (const bed of room.beds) {
        if (bed.assignedUserId) {
          // Get user details


          const user = await this.userModel.findOne({ enrollId: bed.assignedUserId.toString() }).exec();

          const bedStatus = bed.status || 'vacant';
          assignments.push({
            roomId: room._id.toString(),
            roomNumber: room.roomNumber,
            floor: room.floor,
            bedNumber: bed.bedNumber,
            status: bed.assignedUserId ? 'occupied' : bedStatus,
            assignedUser: user ? {
              enrollId: user.enrollId,
              staffNumber: user.staffNumber,
              name: user.name,
              departmentId: user.departmentId,
              email: user.email,
              phone: user.phone,
            } : null,
          });
        }
      }
    }

    return {
      totalAssignments: assignments.length,
      assignments,
    };
  }

  // API 7: Get all rooms with beds and their user assignments
  async getAllRoomsWithBedAssignments(facilityId?: string) {
    const query: any = {};
    if (facilityId) {
      query.facilityId = facilityId; // Filter by facility if provided
    }
    const rooms = await this.roomModel.find(query).exec();
    const roomsWithAssignments = await Promise.all(
      rooms.map(async (room) => {
        const bedsWithUsers = await Promise.all(
          room.beds.map(async (bed) => {
            let assignedUser: {
              enrollId: string | undefined;
              staffNumber: string | undefined;
              name: string;
              departmentId: number | undefined;
              email: string | undefined;
              phone: string | undefined;
            } | null = null;

            if (bed.assignedUserId) {
              const user = await this.userModel.findOne({ enrollId: bed.assignedUserId.toString() }).exec();
              if (user) {
                assignedUser = {
                  enrollId: user.enrollId,
                  staffNumber: user.staffNumber,
                  name: user.name,
                  departmentId: user.departmentId,
                  email: user.email,
                  phone: user.phone,
                };
              }
            }

            // Determine bed status: occupied > out of order > vacant
            let bedStatus = bed.status || 'vacant';
            if (bed.assignedUserId) {
              bedStatus = 'occupied';
            }

            return {
              bedNumber: bed.bedNumber,
              status: bedStatus,
              assignedUserId: bed.assignedUserId || null,
              assignedUser: assignedUser,
            };
          })
        );

        return {
          roomId: room._id.toString(),
          roomNumber: room.roomNumber,
          floor: room.floor,
          totalBeds: room.beds.length,
          activeBeds: room.beds.filter(b => b.status !== 'out of order').length,
          assignedBeds: room.beds.filter(b => b.assignedUserId).length,
          beds: bedsWithUsers,
          createdAt: (room as any).createdAt,
          updatedAt: (room as any).updatedAt,
        };
      })
    );

    return {
      totalRooms: roomsWithAssignments.length,
      rooms: roomsWithAssignments,
    };
  }

  // API 8: Get complete data - all rooms, all beds, and all user connections
  async getCompleteRoomBedUserData(facilityId?: string) {
    let rooms: any[] = [];

    if (facilityId) {
      // Handle both ObjectId and string formats - similar to findByFacility
      let facilityObjectId: Types.ObjectId | string;
      if (Types.ObjectId.isValid(facilityId)) {
        facilityObjectId = new Types.ObjectId(facilityId);
      } else {
        facilityObjectId = facilityId;
      }

      // Query rooms - try with ObjectId first (exclude deleted rooms)
      rooms = await this.roomModel.find({
        facilityId: facilityObjectId,
        deletedAt: { $exists: false } // Exclude deleted rooms
      }).sort({ createdAt: -1 }).lean().exec(); // Sort by newest first

      // If no rooms found and facilityId is a valid ObjectId string, try querying with string format
      if (rooms.length === 0 && Types.ObjectId.isValid(facilityId)) {
        this.logger.debug(`No rooms found with ObjectId format, trying string format for facilityId: ${facilityId}`);
        rooms = await this.roomModel.find({
          $or: [
            { facilityId: facilityId },
            { facilityId: new Types.ObjectId(facilityId) }
          ],
          deletedAt: { $exists: false } // Exclude deleted rooms
        } as any).sort({ createdAt: -1 }).lean().exec(); // Sort by newest first
      }

      this.logger.log(`Found ${rooms.length} rooms for facilityId: ${facilityId}`);
    } else {
      // No facilityId - get all rooms (exclude deleted)
      rooms = await this.roomModel.find({
        deletedAt: { $exists: false } // Exclude deleted rooms
      }).sort({ createdAt: -1 }).lean().exec(); // Sort by newest first
      this.logger.log(`Found ${rooms.length} rooms (no facilityId filter)`);
    }

    const completeData = await Promise.all(
      rooms.map(async (room) => {
        const bedsWithCompleteUserData = await Promise.all(
          room.beds.map(async (bed) => {
            let assignedUser: {
              enrollId: string | undefined;
              staffNumber: string | undefined;
              name: string;
              departmentId: number | undefined;
              email: string | undefined;
              phone: string | undefined;
              idNumber: string | undefined;
              mobile: string | undefined;
              address: string | undefined;
              sex: string | undefined;
            } | null = null;

            if (bed.assignedUserId) {
              const user = await this.userModel.findOne({ enrollId: bed.assignedUserId.toString() }).exec();
              if (user) {
                assignedUser = {
                  enrollId: user.enrollId,
                  staffNumber: user.staffNumber,
                  name: user.name,
                  departmentId: user.departmentId,
                  email: user.email,
                  phone: user.phone,
                  idNumber: user.idNumber,
                  mobile: user.mobile,
                  address: user.address,
                  sex: user.sex,
                };
              }
            }

            // Get bed assignment history (only "assigned" actions)
            // Convert room._id to ObjectId if it's a string (lean documents)
            const roomIdForQuery = Types.ObjectId.isValid(room._id)
              ? (typeof room._id === 'string' ? new Types.ObjectId(room._id) : room._id)
              : room._id;

            const historyQuery: any = {
              roomId: roomIdForQuery,
              bedNumber: bed.bedNumber,
              action: 'assigned',
            };

            // If facilityId is provided, also filter by facilityId
            if (facilityId) {
              if (Types.ObjectId.isValid(facilityId)) {
                historyQuery.facilityId = new Types.ObjectId(facilityId);
              } else {
                historyQuery.facilityId = facilityId;
              }
            }

            const bedHistory = await this.bedAssignmentHistoryModel
              .find(historyQuery)
              .sort({ createdAt: -1 }) // Most recent first
              .lean()
              .exec();

            // Format history data
            const assignmentHistory = bedHistory.map((history: any) => ({
              enrollId: history.enrollId,
              clientName: history.clientName || null,
              assignedAt: history.createdAt || history.assignedAt,
              assignedBy: history.assignedBy || null,
              notes: history.notes || null,
            }));

            // Determine bed status: occupied > out of order > vacant
            let bedStatus = bed.status || 'vacant';
            if (bed.assignedUserId) {
              bedStatus = 'occupied';
            }

            return {
              bedNumber: bed.bedNumber,
              status: bedStatus,
              assignedUserId: bed.assignedUserId || null,
              assignedClientName: bed.assignedClientName || null,
              assignedUser: assignedUser,
              assignmentHistory: assignmentHistory, // History of all assignments to this bed
            };
          })
        );

        return {
          roomId: room._id.toString(),
          roomNumber: room.roomNumber,
          floor: room.floor,
          totalBeds: room.beds.length,
          activeBeds: room.beds.filter(b => b.status !== 'out of order').length,
          occupiedBeds: room.beds.filter(b => b.assignedUserId).length,
          availableBeds: room.beds.filter(b => !b.assignedUserId && b.status === 'vacant').length,
          beds: bedsWithCompleteUserData,
          createdAt: (room as any).createdAt,
          updatedAt: (room as any).updatedAt,
        };
      })
    );

    // Calculate summary statistics
    const totalRooms = completeData.length;
    const totalBeds = completeData.reduce((sum, room) => sum + room.totalBeds, 0);
    const totalOccupiedBeds = completeData.reduce((sum, room) => sum + room.occupiedBeds, 0);
    const totalAvailableBeds = completeData.reduce((sum, room) => sum + room.availableBeds, 0);
    const totalActiveBeds = completeData.reduce((sum, room) => sum + room.activeBeds, 0);

    return {
      summary: {
        totalRooms,
        totalBeds,
        totalActiveBeds,
        totalOccupiedBeds,
        totalAvailableBeds,
      },
      rooms: completeData,
    };
  }

  // API 9: Get all bedrooms (beds) with room information
  async getAllBedrooms(facilityId?: string) {
    const query: any = {
      deletedAt: { $exists: false } // Exclude deleted rooms
    };
    if (facilityId) {
      // Use facilityId directly - Mongoose will handle conversion automatically
      // Try both ObjectId and string formats to handle data inconsistencies
      if (Types.ObjectId.isValid(facilityId)) {
        const objectId = new Types.ObjectId(facilityId);
        // Query for both ObjectId and string formats
        query.$or = [
          { facilityId: objectId },
          { facilityId: objectId.toString() },
          { facilityId: facilityId }
        ];
      } else {
        query.facilityId = facilityId;
      }
    }

    this.logger.log(`Querying beds for facilityId: ${facilityId}, query: ${JSON.stringify(query)}`);
    const rooms = await this.roomModel.find(query).exec();
    this.logger.log(`Found ${rooms.length} rooms for facilityId: ${facilityId}`);

    const allBedrooms: Array<{
      bedId: string; // Combination of roomId and bedNumber for unique identification
      roomId: string;
      roomNumber: string;
      floor: number;
      bedNumber: string;
      status: string;
      assignedUserId: number | null;
    }> = [];

    for (const room of rooms) {
      for (const bed of room.beds) {
        // Determine bed status: occupied > out of order > vacant
        let bedStatus = bed.status || 'vacant';
        if (bed.assignedUserId) {
          bedStatus = 'occupied';
        }

        allBedrooms.push({
          bedId: `${room._id.toString()}_${bed.bedNumber}`, // Unique identifier
          roomId: room._id.toString(),
          roomNumber: room.roomNumber,
          floor: room.floor,
          bedNumber: bed.bedNumber,
          status: bedStatus,
          assignedUserId: bed.assignedUserId || null,
        });
      }
    }

    // Sort by room number, then floor, then bed number
    allBedrooms.sort((a, b) => {
      if (a.roomNumber !== b.roomNumber) {
        return a.roomNumber.localeCompare(b.roomNumber);
      }
      if (a.floor !== b.floor) {
        return a.floor - b.floor;
      }
      return a.bedNumber.localeCompare(b.bedNumber);
    });

    return {
      total: allBedrooms.length,
      occupied: allBedrooms.filter(b => b.status === 'occupied').length,
      vacant: allBedrooms.filter(b => b.status === 'vacant').length,
      outOfOrder: allBedrooms.filter(b => b.status === 'out of order').length,
      bedrooms: allBedrooms,
    };
  }

  // Get all users that are NOT assigned to any bed
  // NOTE: This works only with Yunatt users (staff_users collection), it does NOT use local clients.
  async getUnassignedClients(facilityId?: string) {
    // 1) Get all users (optionally filtered by facility)
    const userQuery: any = {};
    if (facilityId) {
      // In staff_users, facilityId is stored as string
      userQuery.facilityId = facilityId;
    }
    const allUsers = await this.userModel.find(userQuery).lean().exec();

    if (allUsers.length === 0) {
      this.logger.log('No users found when computing unassigned clients');
      return [];
    }

    // 2) Get all rooms for this facility - try both ObjectId and string formats
    let rooms: any[] = [];
    if (facilityId) {
      // Try with ObjectId first
      if (Types.ObjectId.isValid(facilityId)) {
        const facilityObjectId = new Types.ObjectId(facilityId);
        rooms = await this.roomModel.find({ facilityId: facilityObjectId }).lean().exec();

        // If no rooms found, try with string format
        if (rooms.length === 0) {
          rooms = await this.roomModel.find({ facilityId: facilityId }).lean().exec();
        }
      } else {
        rooms = await this.roomModel.find({ facilityId: facilityId }).lean().exec();
      }
    } else {
      // No facilityId - get all rooms
      rooms = await this.roomModel.find({}).lean().exec();
    }

    this.logger.log(`Found ${rooms.length} rooms for facilityId: ${facilityId || 'ALL'}`);

    // 3) Collect all assigned enrollIds from beds
    const assignedEnrollIds = new Set<number | string>();
    rooms.forEach(room => {
      if (room.beds && Array.isArray(room.beds)) {
        room.beds.forEach((bed: any) => {
          if (bed.assignedUserId !== undefined && bed.assignedUserId !== null) {
            assignedEnrollIds.add(bed.assignedUserId);
          }
        });
      }
    });

    this.logger.log(`Found ${assignedEnrollIds.size} assigned enrollIds: ${Array.from(assignedEnrollIds).slice(0, 10).join(', ')}${assignedEnrollIds.size > 10 ? '...' : ''}`);

    // If no beds are assigned, all users are unassigned
    if (assignedEnrollIds.size === 0) {
      this.logger.log(`All ${allUsers.length} users are unassigned (no beds have assignedUserId)`);
      return allUsers;
    }

    // 4) Build a fast lookup for assigned enrollIds as numbers and strings
    const assignedEnrollIdNums = new Set<number>();
    const assignedEnrollIdStrs = new Set<string>();
    assignedEnrollIds.forEach(id => {
      if (typeof id === 'number') {
        assignedEnrollIdNums.add(id);
        assignedEnrollIdStrs.add(id.toString());
      } else {
        assignedEnrollIdStrs.add(id);
        const num = parseInt(id, 10);
        if (!isNaN(num)) {
          assignedEnrollIdNums.add(num);
        }
      }
    });

    // 5) Filter out users whose enrollId/id matches an assigned enrollId
    let excludedCount = 0;
    const unassignedUsers = allUsers.filter(user => {
      const enrollIdRaw = user.enrollId || user.id;
      if (!enrollIdRaw) {
        // No enrollId/id → cannot be assigned to a bed, include them
        return true;
      }

      // Convert user's enrollId to number for comparison
      let userEnrollIdNum: number | null = null;
      let userEnrollIdStr: string = '';

      if (typeof enrollIdRaw === 'number') {
        userEnrollIdNum = enrollIdRaw;
        userEnrollIdStr = enrollIdRaw.toString();
      } else {
        userEnrollIdStr = enrollIdRaw.toString();
        userEnrollIdNum = parseInt(userEnrollIdStr, 10);
        if (isNaN(userEnrollIdNum)) {
          userEnrollIdNum = null;
        }
      }

      // Check if this user's enrollId matches any assigned enrollId
      if (userEnrollIdNum !== null && assignedEnrollIdNums.has(userEnrollIdNum)) {
        excludedCount++;
        return false; // Exclude - user has bed assigned
      }

      if (assignedEnrollIdStrs.has(userEnrollIdStr)) {
        excludedCount++;
        return false; // Exclude - user has bed assigned
      }

      // User is not assigned to any bed - include them
      return true;
    });

    this.logger.log(`Excluded ${excludedCount} users that have beds assigned`);

    this.logger.log(
      `Found ${unassignedUsers.length} unassigned users out of ${allUsers.length} total users (facilityId: ${facilityId || 'ALL'})`,
    );

    return unassignedUsers;
  }

  // Helper method to enrich rooms with facility name
  private async enrichWithFacilityName(rooms: any[]) {
    if (!rooms || rooms.length === 0) {
      return rooms;
    }

    // Get all unique facilityIds
    const facilityIds = [...new Set(
      rooms
        .map(room => room.facilityId)
        .filter((id): id is any => !!id)
        .map(id => {
          // Convert to string for consistent handling
          if (typeof id === 'string') return id;
          if (id && typeof id.toString === 'function') return id.toString();
          return String(id);
        })
    )];

    if (facilityIds.length === 0) {
      // No facilityIds, just return rooms with facilityName null
      return rooms.map(room => ({
        ...room,
        facilityName: null,
      }));
    }

    // Convert valid ObjectIds for querying
    const objectIds = facilityIds
      .filter(id => Types.ObjectId.isValid(id))
      .map(id => new Types.ObjectId(id));

    // Fetch facilities by ObjectId
    const facilities = await this.facilityModel
      .find({ _id: { $in: objectIds } })
      .select('_id name')
      .lean()
      .exec();

    // Create map of facilityId (in multiple formats) -> facilityName
    const facilityMap = new Map<string, string>();
    facilities.forEach(facility => {
      const facilityIdStr = facility._id.toString();
      facilityMap.set(facilityIdStr, facility.name);
      if (facility._id instanceof Types.ObjectId) {
        facilityMap.set(facility._id.toHexString(), facility.name);
      }
    });

    // Enrich rooms with facilityName
    return rooms.map(room => {
      const facilityIdStr = room.facilityId
        ? (typeof room.facilityId === 'string'
          ? room.facilityId
          : room.facilityId.toString())
        : null;

      return {
        ...room,
        facilityName: facilityIdStr ? (facilityMap.get(facilityIdStr) || null) : null,
      };
    });
  }

  // Helper method to format room with user details
  private async formatRoomWithUserDetails(room: RoomDocument) {
    const bedsWithUserDetails = await Promise.all(
      room.beds.map(async (bed) => {
        // Return bed status as-is from database (don't override based on assignedUserId)
        const bedStatus = bed.status || 'vacant';

        if (bed.assignedUserId) {
          const user = await this.userModel.findOne({ enrollId: bed.assignedUserId.toString() }).exec();
          return {
            bedNumber: bed.bedNumber,
            status: bedStatus,
            assignedUserId: bed.assignedUserId,
            assignedClientName: bed.assignedClientName || null,
            assignedUser: user ? {
              enrollId: user.enrollId,
              staffNumber: user.staffNumber,
              name: user.name,
              departmentId: user.departmentId,
              email: user.email,
              phone: user.phone,
            } : null,
          };
        }
        return {
          bedNumber: bed.bedNumber,
          status: bedStatus,
          assignedUserId: bed.assignedUserId,
          assignedClientName: bed.assignedClientName || null,
          assignedUser: null,
        };
      })
    );

    return {
      _id: room._id,
      roomNumber: room.roomNumber,
      floor: room.floor,
      beds: bedsWithUserDetails,
      createdAt: (room as any).createdAt,
      updatedAt: (room as any).updatedAt,
    };
  }
}

