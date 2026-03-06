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
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';

@Injectable()
export class RoomsService {
  private readonly logger = new Logger(RoomsService.name);

  constructor(
    @InjectModel(Room.name) private roomModel: Model<RoomDocument>,
    @InjectModel(StaffUser.name) private userModel: Model<StaffUserDocument>,
    @InjectModel(BedAssignmentHistory.name) private bedAssignmentHistoryModel: Model<BedAssignmentHistoryDocument>,
    @InjectModel(Client.name) private clientModel: Model<ClientDocument>,
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
  ) { }

  // Parse Base64 Excel file and process rooms
  async uploadExcel(uploadExcelDto: UploadExcelDto, shelterId: string) {
    if (!shelterId) {
      throw new BadRequestException('Shelter ID is required for bulk upload');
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

          // Check if room exists (within same shelter)
          const existingRoom = await this.roomModel.findOne({
            roomNumber: roomData.roomNumber,
            floor: roomData.floor,
            shelterId: shelterId,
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
              shelterId: shelterId, // Set shelterId from token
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

  // Get all rooms (with beds) - optional shelterId filter for admin
  async findAll(shelterId?: string, roomNumber?: string, status?: string, includeShelterName: boolean = false, page: number = 1, limit: number = 10, noPagination: boolean = false) {
    // Build base query - exclude deleted rooms (where deletedAt doesn't exist or is null)
    const baseQuery: any = {
      $or: [
        { deletedAt: { $exists: false } },
        { deletedAt: null }
      ]
    };

    const query: any = { ...baseQuery };
    if (shelterId) {
      // Match both ObjectId and string formats to handle inconsistent storage
      const shelterObjectId = Types.ObjectId.isValid(shelterId) ? new Types.ObjectId(shelterId) : null;
      const shelterConditions = [
        { shelterId: shelterId },
        ...(shelterObjectId ? [{ shelterId: shelterObjectId }] : []),
      ];
      // Combine with existing $or (deletedAt) using $and
      query.$and = [
        { $or: query.$or }, // deletedAt conditions
        { $or: shelterConditions }, // shelterId conditions
      ];
      delete query.$or;
    }
    if (roomNumber) {
      // Filter by room number (case-insensitive partial match)
      query.roomNumber = { $regex: roomNumber, $options: 'i' };
    }

    const rooms = await this.roomModel.find(query).sort({ createdAt: -1 }).lean().exec(); // Sort by newest first

    // Format rooms with bed status and apply status filter
    let formattedRooms = rooms.map(room => {
      const bedsWithStatus = room.beds.map(bed => {
        // Determine status with full legacy fallback support
        let bedStatus: string;
        if (bed.status) {
          bedStatus = bed.status;
        } else if (bed.assignedUserId) {
          bedStatus = 'occupied'; // Legacy: had assignedUserId but no status field
        } else if ((bed as any).isActive === false) {
          bedStatus = 'out of order'; // Legacy: used isActive=false for out of order
        } else {
          bedStatus = 'vacant';
        }

        return {
          bedNumber: bed.bedNumber,
          status: bedStatus,
          assignedUserId: bed.assignedUserId || null,
          assignedClientName: bed.assignedClientName || null,
        };
      });
      console.log('Formatted beds:', JSON.stringify(bedsWithStatus));

      // Convert shelterId to string if it exists (handle both ObjectId and string formats)
      let shelterIdStr: string | null = null;
      if (room.shelterId) {
        if (typeof room.shelterId === 'string') {
          shelterIdStr = room.shelterId;
        } else if (room.shelterId.toString) {
          shelterIdStr = room.shelterId.toString();
        } else {
          shelterIdStr = String(room.shelterId);
        }
      }

      return {
        _id: room._id,
        roomNumber: room.roomNumber,
        floor: room.floor,
        shelterId: shelterIdStr,
        beds: bedsWithStatus,
        createdAt: (room as any).createdAt,
        updatedAt: (room as any).updatedAt,
      };
    });

    // Apply status filter on beds
    if (status) {
      console.log('Applying status filter:', status);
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

    // Enrich with shelter name if requested (for admin users)
    if (includeShelterName) {
      formattedRooms = await this.enrichWithShelterName(formattedRooms);
    }

    // Apply pagination
    const total = formattedRooms.length;
    if (noPagination) {
      return {
        data: formattedRooms,
        pagination: { page: 1, limit: total, total, totalPages: 1 },
      };
    }
    const skip = (page - 1) * limit;
    const paginatedRooms = formattedRooms.slice(skip, skip + limit);
    const totalPages = Math.ceil(total / limit);

    return {
      data: paginatedRooms,
      pagination: { page, limit, total, totalPages },
    };
  }

  // Get all rooms for a shelter
  async findByShelter(shelterId: string, roomNumber?: string, status?: string, page: number = 1, limit: number = 10, noPagination: boolean = false) {
    if (!shelterId) {
      this.logger.warn('findByShelter called with empty shelterId');
      return [];
    }

    // Handle both ObjectId string and regular string formats
    let shelterObjectId: Types.ObjectId | string;
    if (Types.ObjectId.isValid(shelterId)) {
      shelterObjectId = new Types.ObjectId(shelterId);
    } else {
      shelterObjectId = shelterId;
    }

    // Build query - exclude deleted rooms (where deletedAt doesn't exist or is null)
    const queryConditions: any[] = [
      { shelterId: shelterObjectId },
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

    // If no rooms found and shelterId is a valid ObjectId string, try querying with string format
    if (rooms.length === 0 && Types.ObjectId.isValid(shelterId)) {
      this.logger.debug(`No rooms found with ObjectId format, trying string format for shelterId: ${shelterId}`);
      const fallbackQuery: any = {
        $and: [
          {
            $or: [
              { shelterId: shelterId },
              { shelterId: new Types.ObjectId(shelterId) }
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

    this.logger.log(`Found ${rooms.length} rooms for shelterId: ${shelterId}`);

    // Format rooms with bed status and apply status filter
    let formattedRooms = rooms.map(room => {
      const bedsWithStatus = room.beds.map(bed => {
        // Determine status with full legacy fallback support
        let bedStatus: string;
        if (bed.status) {
          bedStatus = bed.status;
        } else if (bed.assignedUserId) {
          bedStatus = 'occupied'; // Legacy: had assignedUserId but no status field
        } else if ((bed as any).isActive === false) {
          bedStatus = 'out of order'; // Legacy: used isActive=false for out of order
        } else {
          bedStatus = 'vacant';
        }

        return {
          bedNumber: bed.bedNumber,
          status: bedStatus,
          assignedUserId: bed.assignedUserId || null,
          assignedClientName: bed.assignedClientName || null,
        };
      });

      // Convert shelterId to string if it exists (handle both ObjectId and string formats)
      let shelterIdStr: string | null = null;
      if (room.shelterId) {
        if (typeof room.shelterId === 'string') {
          shelterIdStr = room.shelterId;
        } else if (room.shelterId.toString) {
          shelterIdStr = room.shelterId.toString();
        } else {
          shelterIdStr = String(room.shelterId);
        }
      } else {
        this.logger.warn(`Room ${room.roomNumber} (${room._id}) has no shelterId`);
      }

      return {
        _id: room._id,
        roomNumber: room.roomNumber,
        floor: room.floor,
        shelterId: shelterIdStr,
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

    // Apply pagination
    const total = formattedRooms.length;
    if (noPagination) {
      return {
        data: formattedRooms,
        pagination: { page: 1, limit: total, total, totalPages: 1 },
      };
    }
    const skip = (page - 1) * limit;
    const paginatedRooms = formattedRooms.slice(skip, skip + limit);
    const totalPages = Math.ceil(total / limit);

    return {
      data: paginatedRooms,
      pagination: { page, limit, total, totalPages },
    };
  }

  // Get room by room number (within shelter)
  async findByRoomNumber(roomNumber: string, shelterId?: string) {
    const query: any = {
      roomNumber,
      deletedAt: { $exists: false } // Exclude deleted rooms
    };
    if (shelterId) {
      // Match both ObjectId and string formats
      const shelterObjectId = Types.ObjectId.isValid(shelterId) ? new Types.ObjectId(shelterId) : null;
      query.$or = [
        { shelterId: shelterId },
        ...(shelterObjectId ? [{ shelterId: shelterObjectId }] : []),
      ];
    }
    return this.roomModel.findOne(query).exec();
  }

  // Create a single room
  async create(createRoomDto: CreateRoomDto, shelterId: string) {
    if (!shelterId) {
      throw new BadRequestException('Shelter ID is required to create a room');
    }

    // Check if room number already exists within the same shelter
    const existing = await this.roomModel.findOne({
      roomNumber: createRoomDto.roomNumber,
      shelterId: shelterId,
    });

    if (existing) {
      // Update existing
      return this.roomModel.findByIdAndUpdate(existing._id, createRoomDto, {
        new: true,
      });
    }

    // Create new with shelterId
    return this.roomModel.create({
      ...createRoomDto,
      shelterId: shelterId,
    });
  }

  // Update room
  async update(id: string, updateData: Partial<CreateRoomDto>, shelterId?: string) {
    const query: any = { _id: id };
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
    }

    const updatedRoom = await this.roomModel.findOneAndUpdate(query, updateData, { new: true }).exec();
    if (!updatedRoom) {
      throw new NotFoundException(`Room with ID ${id} not found${shelterId ? ' in this shelter' : ''}`);
    }
    return updatedRoom;
  }

  // Delete room
  async remove(id: string, shelterId?: string) {
    const query: any = { _id: id };
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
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
  async deleteBed(roomId: string, bedNumber: string, shelterId?: string) {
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

    // If shelterId is provided, verify it matches (handle both ObjectId and string formats)
    if (shelterId) {
      const roomShelterId = room.shelterId?.toString();
      const filterShelterId = shelterId.toString();
      if (roomShelterId !== filterShelterId) {
        throw new NotFoundException(`Room with ID ${roomId} not found for this shelter`);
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
  async deleteRoom(roomId: string, shelterId?: string) {
    const query: any = {
      _id: roomId,
      deletedAt: { $exists: false } // Only find non-deleted rooms
    };
    if (shelterId) {
      query.shelterId = shelterId;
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
  async createRoomWithBed(createRoomWithBedDto: CreateRoomWithBedDto, shelterId: string) {
    if (!shelterId) {
      throw new BadRequestException('Shelter ID is required to create a room');
    }

    // Validate beds array
    if (!createRoomWithBedDto.beds || !Array.isArray(createRoomWithBedDto.beds) || createRoomWithBedDto.beds.length === 0) {
      throw new BadRequestException('At least one bed is required to create a room');
    }

    // Convert shelterId to ObjectId if it's a string
    const shelterObjectId = Types.ObjectId.isValid(shelterId) ? new Types.ObjectId(shelterId) : shelterId;

    // Check if room number already exists within the same shelter
    const existing = await this.roomModel.findOne({
      roomNumber: createRoomWithBedDto.roomNumber,
      shelterId: shelterObjectId,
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
      shelterId: shelterObjectId, // Set shelterId from token
    };

    try {
      return await this.roomModel.create(roomData);
    } catch (error: any) {
      // Handle MongoDB duplicate key error
      if (error.code === 11000) {
        // Check if it's a duplicate room number in the same shelter
        if (error.keyPattern && error.keyPattern.roomNumber && error.keyPattern.shelterId) {
          throw new BadRequestException(
            `Room number "${createRoomWithBedDto.roomNumber}" already exists in this shelter. Please use a different room number or update the existing room.`
          );
        } else if (error.keyPattern && error.keyPattern.roomNumber && !error.keyPattern.shelterId) {
          // Old index issue - roomNumber only (should be compound with shelterId)
          this.logger.error(
            `❌ Database Index Issue Detected: There is an old index on 'roomNumber' only. ` +
            `This prevents different shelters from using the same room number. ` +
            `Please run the fix script: node fix-rooms-index.js`
          );
          throw new BadRequestException(
            `Room number "${createRoomWithBedDto.roomNumber}" already exists in the database. ` +
            `The database has an incorrect index that prevents different shelters from using the same room number. ` +
            `Please run the fix script: node fix-rooms-index.js to fix this issue. ` +
            `After fixing, you will be able to create room "${createRoomWithBedDto.roomNumber}" for your shelter.`
          );
        }
      }
      // Re-throw other errors
      this.logger.error(`Error creating room: ${error.message}`, error.stack);
      throw error;
    }
  }

  // API 2: Add bed(s) to existing room
  async addBedToRoom(roomId: string, addBedToRoomDto: AddBedToRoomDto, shelterId?: string) {
    const query: any = {
      _id: roomId,
      deletedAt: { $exists: false } // Exclude deleted rooms
    };
    if (shelterId) {
      query.shelterId = shelterId;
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
  async updateBedStatus(roomId: string, updateBedStatusDto: UpdateBedStatusDto, shelterId?: string) {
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

    if (shelterId) {
      // Convert shelterId to ObjectId for proper query matching
      if (Types.ObjectId.isValid(shelterId)) {
        queryConditions.push({ shelterId: new Types.ObjectId(shelterId) });
      } else {
        queryConditions.push({ shelterId: shelterId });
      }
    }

    const query = { $and: queryConditions };

    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found${shelterId ? ' in this shelter' : ''}`);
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
  async assignUserToBed(roomId: string, bedNumber: string, assignUserToBedDto: AssignUserToBedDto, shelterId?: string) {
    const query: any = { _id: roomId };
    if (shelterId) {
      // Convert shelterId to ObjectId for proper query matching
      if (Types.ObjectId.isValid(shelterId)) {
        query.shelterId = new Types.ObjectId(shelterId);
      } else {
        query.shelterId = shelterId;
      }
    }
    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found${shelterId ? ' in this shelter' : ''}`);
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
      const shelterObjectId = Types.ObjectId.isValid(shelterId || '')
        ? new Types.ObjectId(shelterId)
        : (room.shelterId || shelterId);

      await this.bedAssignmentHistoryModel.create({
        roomId: room._id,
        roomNumber: room.roomNumber,
        bedNumber: bedNumber,
        enrollId: previousEnrollId,
        action: 'unassigned',
        shelterId: shelterObjectId,
      });
    }

    // Assign user to bed and mark as occupied
    bed.assignedUserId = assignUserToBedDto.enrollId;
    bed.status = 'occupied';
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
    const shelterObjectId = Types.ObjectId.isValid(shelterId || '')
      ? new Types.ObjectId(shelterId)
      : (room.shelterId || shelterId);

    await this.bedAssignmentHistoryModel.create({
      roomId: room._id,
      roomNumber: room.roomNumber,
      bedNumber: bedNumber,
      enrollId: assignUserToBedDto.enrollId,
      clientName: assignUserToBedDto.clientName || undefined,
      action: 'assigned',
      shelterId: shelterObjectId,
    });

    // Return room with user details
    const updatedRoom = await this.roomModel.findById(roomId).exec();
    if (!updatedRoom) {
      throw new NotFoundException(`Room with ID ${roomId} not found after update`);
    }
    return this.formatRoomWithUserDetails(updatedRoom);
  }

  // API 5: Unassign user from bed
  async unassignUserFromBed(roomId: string, bedNumber: string, shelterId?: string) {
    const query: any = { _id: roomId };
    if (shelterId) {
      // Convert shelterId to ObjectId for proper query matching
      if (Types.ObjectId.isValid(shelterId)) {
        query.shelterId = new Types.ObjectId(shelterId);
      } else {
        query.shelterId = shelterId;
      }
    }
    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found${shelterId ? ' in this shelter' : ''}`);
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

    // Unassign user from bed and reset status to vacant
    bed.assignedUserId = undefined;
    bed.assignedClientName = undefined;
    bed.status = 'vacant';
    await room.save();

    // Create history record for unassignment
    const shelterObjectId = Types.ObjectId.isValid(shelterId || '')
      ? new Types.ObjectId(shelterId)
      : (room.shelterId || shelterId);

    await this.bedAssignmentHistoryModel.create({
      roomId: room._id,
      roomNumber: room.roomNumber,
      bedNumber: bedNumber,
      enrollId: enrollId,
      action: 'unassigned',
      shelterId: shelterObjectId,
    });

    return room;
  }

  // API 6: Get all bed assignments with user details
  async getAllBedAssignments(shelterId?: string) {
    const query: any = {
      deletedAt: { $exists: false } // Exclude deleted rooms
    };
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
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
  async getAllRoomsWithBedAssignments(shelterId?: string) {
    const query: any = {};
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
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
  async getCompleteRoomBedUserData(shelterId?: string) {
    let rooms: any[] = [];

    if (shelterId) {
      // Handle both ObjectId and string formats - similar to findByShelter
      let shelterObjectId: Types.ObjectId | string;
      if (Types.ObjectId.isValid(shelterId)) {
        shelterObjectId = new Types.ObjectId(shelterId);
      } else {
        shelterObjectId = shelterId;
      }

      // Query rooms - try with ObjectId first (exclude deleted rooms)
      rooms = await this.roomModel.find({
        shelterId: shelterObjectId,
        deletedAt: { $exists: false } // Exclude deleted rooms
      }).sort({ createdAt: -1 }).lean().exec(); // Sort by newest first

      // If no rooms found and shelterId is a valid ObjectId string, try querying with string format
      if (rooms.length === 0 && Types.ObjectId.isValid(shelterId)) {
        this.logger.debug(`No rooms found with ObjectId format, trying string format for shelterId: ${shelterId}`);
        rooms = await this.roomModel.find({
          $or: [
            { shelterId: shelterId },
            { shelterId: new Types.ObjectId(shelterId) }
          ],
          deletedAt: { $exists: false } // Exclude deleted rooms
        } as any).sort({ createdAt: -1 }).lean().exec(); // Sort by newest first
      }

      this.logger.log(`Found ${rooms.length} rooms for shelterId: ${shelterId}`);
    } else {
      // No shelterId - get all rooms (exclude deleted)
      rooms = await this.roomModel.find({
        deletedAt: { $exists: false } // Exclude deleted rooms
      }).sort({ createdAt: -1 }).lean().exec(); // Sort by newest first
      this.logger.log(`Found ${rooms.length} rooms (no shelterId filter)`);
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

            // If shelterId is provided, also filter by shelterId
            if (shelterId) {
              if (Types.ObjectId.isValid(shelterId)) {
                historyQuery.shelterId = new Types.ObjectId(shelterId);
              } else {
                historyQuery.shelterId = shelterId;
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
  async getAllBedrooms(shelterId?: string) {
    const query: any = {
      deletedAt: { $exists: false } // Exclude deleted rooms
    };
    if (shelterId) {
      // Use shelterId directly - Mongoose will handle conversion automatically
      // Try both ObjectId and string formats to handle data inconsistencies
      if (Types.ObjectId.isValid(shelterId)) {
        const objectId = new Types.ObjectId(shelterId);
        // Query for both ObjectId and string formats
        query.$or = [
          { shelterId: objectId },
          { shelterId: objectId.toString() },
          { shelterId: shelterId }
        ];
      } else {
        query.shelterId = shelterId;
      }
    }

    this.logger.log(`Querying beds for shelterId: ${shelterId}, query: ${JSON.stringify(query)}`);
    const rooms = await this.roomModel.find(query).exec();
    this.logger.log(`Found ${rooms.length} rooms for shelterId: ${shelterId}`);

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
  async getUnassignedClients(shelterId?: string) {
    // 1) Get all users (optionally filtered by shelter)
    const userQuery: any = {};
    if (shelterId) {
      // In staff_users, shelterId is stored as string
      userQuery.shelterId = shelterId;
    }
    const allUsers = await this.userModel.find(userQuery).lean().exec();

    if (allUsers.length === 0) {
      this.logger.log('No users found when computing unassigned clients');
      return [];
    }

    // 2) Get all rooms for this shelter - try both ObjectId and string formats
    let rooms: any[] = [];
    if (shelterId) {
      // Try with ObjectId first
      if (Types.ObjectId.isValid(shelterId)) {
        const shelterObjectId = new Types.ObjectId(shelterId);
        rooms = await this.roomModel.find({ shelterId: shelterObjectId }).lean().exec();

        // If no rooms found, try with string format
        if (rooms.length === 0) {
          rooms = await this.roomModel.find({ shelterId: shelterId }).lean().exec();
        }
      } else {
        rooms = await this.roomModel.find({ shelterId: shelterId }).lean().exec();
      }
    } else {
      // No shelterId - get all rooms
      rooms = await this.roomModel.find({}).lean().exec();
    }

    this.logger.log(`Found ${rooms.length} rooms for shelterId: ${shelterId || 'ALL'}`);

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
      `Found ${unassignedUsers.length} unassigned users out of ${allUsers.length} total users (shelterId: ${shelterId || 'ALL'})`,
    );

    return unassignedUsers;
  }

  // Helper method to enrich rooms with shelter name
  private async enrichWithShelterName(rooms: any[]) {
    if (!rooms || rooms.length === 0) {
      return rooms;
    }

    // Get all unique shelterIds
    const shelterIds = [...new Set(
      rooms
        .map(room => room.shelterId)
        .filter((id): id is any => !!id)
        .map(id => {
          // Convert to string for consistent handling
          if (typeof id === 'string') return id;
          if (id && typeof id.toString === 'function') return id.toString();
          return String(id);
        })
    )];

    if (shelterIds.length === 0) {
      // No shelterIds, just return rooms with shelterName null
      return rooms.map(room => ({
        ...room,
        shelterName: null,
      }));
    }

    // Convert valid ObjectIds for querying
    const objectIds = shelterIds
      .filter(id => Types.ObjectId.isValid(id))
      .map(id => new Types.ObjectId(id));

    // Fetch shelters by ObjectId
    const shelters = await this.shelterModel
      .find({ _id: { $in: objectIds } })
      .select('_id name')
      .lean()
      .exec();

    // Create map of shelterId (in multiple formats) -> shelterName
    const shelterMap = new Map<string, string>();
    shelters.forEach(shelter => {
      const shelterIdStr = shelter._id.toString();
      shelterMap.set(shelterIdStr, shelter.name);
      if (shelter._id instanceof Types.ObjectId) {
        shelterMap.set(shelter._id.toHexString(), shelter.name);
      }
    });

    // Enrich rooms with shelterName
    return rooms.map(room => {
      const shelterIdStr = room.shelterId
        ? (typeof room.shelterId === 'string'
          ? room.shelterId
          : room.shelterId.toString())
        : null;

      return {
        ...room,
        shelterName: shelterIdStr ? (shelterMap.get(shelterIdStr) || null) : null,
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

