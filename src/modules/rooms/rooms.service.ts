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

@Injectable()
export class RoomsService {
  private readonly logger = new Logger(RoomsService.name);

  constructor(
    @InjectModel(Room.name) private roomModel: Model<RoomDocument>,
    @InjectModel(StaffUser.name) private userModel: Model<StaffUserDocument>,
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
          const isActiveStr = this.getFieldValue(row, ['Is Active', 'isActive', 'IsActive', 'is_active', 'Is_Active', 'Active', 'active']);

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
            // Parse isActive (accepts true/false, 1/0, "true"/"false")
            let isActive = true; // default
            if (isActiveStr !== undefined && isActiveStr !== null && isActiveStr !== '') {
              const isActiveLower = String(isActiveStr).toLowerCase().trim();
              isActive = isActiveLower === 'true' || isActiveLower === '1' || isActiveLower === 'yes';
            }

            // Check for duplicate bed number in this room
            const existingBed = roomData.beds.find(b => b.bedNumber === bedNumber);
            if (!existingBed) {
              roomData.beds.push({
                bedNumber: bedNumber.trim(),
                isActive: isActive,
              });
              console.log(`Added bed ${bedNumber} to room ${roomNumber}`);
            } else {
              // Update existing bed status
              existingBed.isActive = isActive;
              console.log(`Updated bed ${bedNumber} status in room ${roomNumber}`);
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
                existingRoom.beds[existingBedIndex].isActive = newBed.isActive;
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
  async findAll(shelterId?: string) {
    const query: any = {};
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
    }
    const rooms = await this.roomModel.find(query).exec();

    // Format rooms with bed status
    const formattedRooms = rooms.map(room => {
      const bedsWithStatus = room.beds.map(bed => ({
        bedNumber: bed.bedNumber,
        isActive: bed.isActive,
        assignedUserId: bed.assignedUserId || null,
        status: bed.assignedUserId ? 'occupied' : 'available', // Dynamic status: occupied if assigned, available if not
      }));

      return {
        _id: room._id,
        roomNumber: room.roomNumber,
        floor: room.floor,
        beds: bedsWithStatus,
        createdAt: (room as any).createdAt,
        updatedAt: (room as any).updatedAt,
      };
    });

    return formattedRooms;
  }

  // Get all rooms for a shelter
  async findByShelter(shelterId: string) {
    const rooms = await this.roomModel.find({ shelterId }).exec();

    // Format rooms with bed status
    const formattedRooms = rooms.map(room => {
      const bedsWithStatus = room.beds.map(bed => ({
        bedNumber: bed.bedNumber,
        isActive: bed.isActive,
        assignedUserId: bed.assignedUserId || null,
        status: bed.assignedUserId ? 'occupied' : 'available',
      }));

      return {
        _id: room._id,
        roomNumber: room.roomNumber,
        floor: room.floor,
        beds: bedsWithStatus,
        createdAt: (room as any).createdAt,
        updatedAt: (room as any).updatedAt,
      };
    });

    return formattedRooms;
  }

  // Get room by room number (within shelter)
  async findByRoomNumber(roomNumber: string, shelterId?: string) {
    const query: any = { roomNumber };
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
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
    const query: any = { _id: roomId };
    if (shelterId) {
      query.shelterId = shelterId;
    }
    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found`);
    }

    // Find the bed
    const bed = room.beds.find(b => b.bedNumber === bedNumber);
    if (!bed) {
      throw new NotFoundException(`Bed with number ${bedNumber} not found in room ${room.roomNumber}`);
    }

    // Check if bed is active - if active, throw error
    if (bed.isActive) {
      throw new BadRequestException({
        message: `Cannot delete bed ${bedNumber} because it is currently active. Please deactivate the bed first.`,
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
    const query: any = { _id: roomId };
    if (shelterId) {
      query.shelterId = shelterId;
    }
    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found`);
    }

    // Check if any bed in the room is active
    const activeBeds = room.beds.filter(b => b.isActive);
    if (activeBeds.length > 0) {
      const activeBedNumbers = activeBeds.map(b => b.bedNumber).join(', ');
      throw new BadRequestException({
        message: `Cannot delete room ${room.roomNumber} because it has ${activeBeds.length} active bed(s): ${activeBedNumbers}. Please deactivate all beds first.`,
      });
    }

    // Delete the room
    await this.roomModel.findByIdAndDelete(roomId).exec();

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

    // Check if room number already exists within the same shelter
    const existing = await this.roomModel.findOne({
      roomNumber: createRoomWithBedDto.roomNumber,
      shelterId: shelterId,
    });

    // Prepare beds array with default isActive = true if not provided
    const beds: Bed[] = createRoomWithBedDto.beds.map(bed => ({
      bedNumber: bed.bedNumber,
      isActive: bed.isActive !== undefined ? bed.isActive : true,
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
          existing.beds[existingBedIndex].isActive = bedToUpdate.isActive;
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
      shelterId: shelterId, // Set shelterId from token
    };

    return this.roomModel.create(roomData);
  }

  // API 2: Add bed(s) to existing room
  async addBedToRoom(roomId: string, addBedToRoomDto: AddBedToRoomDto, shelterId?: string) {
    const query: any = { _id: roomId };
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
      isActive: addBedToRoomDto.isActive !== undefined ? addBedToRoomDto.isActive : true,
    };

    room.beds.push(newBed);
    await room.save();

    return room;
  }

  // API 3: Update bed status (active/inactive)
  async updateBedStatus(roomId: string, updateBedStatusDto: UpdateBedStatusDto, shelterId?: string) {
    const query: any = { _id: roomId };
    if (shelterId) {
      query.shelterId = shelterId;
    }
    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found`);
    }

    // Find the bed
    const bed = room.beds.find(b => b.bedNumber === updateBedStatusDto.bedNumber);
    if (!bed) {
      throw new NotFoundException(`Bed with number ${updateBedStatusDto.bedNumber} not found in this room`);
    }

    // Update bed status
    bed.isActive = updateBedStatusDto.isActive;
    await room.save();

    return room;
  }

  // API 4: Assign user to bed
  async assignUserToBed(roomId: string, bedNumber: string, assignUserToBedDto: AssignUserToBedDto, shelterId?: string) {
    const query: any = { _id: roomId };
    if (shelterId) {
      query.shelterId = shelterId;
    }
    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found`);
    }

    // Find the bed
    const bed = room.beds.find(b => b.bedNumber === bedNumber);
    if (!bed) {
      throw new NotFoundException(`Bed with number ${bedNumber} not found in this room`);
    }

    // Check if bed is active
    if (!bed.isActive) {
      throw new BadRequestException({
        message: `Cannot assign user to bed ${bedNumber} because it is inactive. Please activate the bed first.`,
      });
    }

    // Verify user exists
    const user = await this.userModel.findOne({ enrollId: assignUserToBedDto.enrollId.toString() }).exec();
    if (!user) {
      throw new NotFoundException(`User with enrollId ${assignUserToBedDto.enrollId} not found`);
    }

    // Check if user is already assigned to another bed
    const allRooms = await this.roomModel.find().exec();
    for (const r of allRooms) {
      const existingBed = r.beds.find(b => b.assignedUserId === assignUserToBedDto.enrollId);
      if (existingBed) {
        throw new BadRequestException({
          message: `User with enrollId ${assignUserToBedDto.enrollId} is already assigned to bed ${existingBed.bedNumber} in room ${r.roomNumber}. Please unassign them first.`,
        });
      }
    }

    // Assign user to bed
    bed.assignedUserId = assignUserToBedDto.enrollId;
    await room.save();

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
      query.shelterId = shelterId;
    }
    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found`);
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

    // Unassign user from bed
    bed.assignedUserId = undefined;
    await room.save();

    return room;
  }

  // API 6: Get all bed assignments with user details
  async getAllBedAssignments(shelterId?: string) {
    const query: any = {};
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
    }
    const rooms = await this.roomModel.find(query).exec();
    const assignments: Array<{
      roomId: string;
      roomNumber: string;
      floor: number;
      bedNumber: string;
      isActive: boolean;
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

          assignments.push({
            roomId: room._id.toString(),
            roomNumber: room.roomNumber,
            floor: room.floor,
            bedNumber: bed.bedNumber,
            isActive: bed.isActive,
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

            return {
              bedNumber: bed.bedNumber,
              isActive: bed.isActive,
              assignedUserId: bed.assignedUserId || null,
              assignedUser: assignedUser,
              status: bed.assignedUserId ? 'active' : 'inactive', // Dynamic status
            };
          })
        );

        return {
          roomId: room._id.toString(),
          roomNumber: room.roomNumber,
          floor: room.floor,
          totalBeds: room.beds.length,
          activeBeds: room.beds.filter(b => b.isActive).length,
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
    const query: any = {};
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
    }
    const rooms = await this.roomModel.find(query).exec();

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

            return {
              bedNumber: bed.bedNumber,
              isActive: bed.isActive,
              assignedUserId: bed.assignedUserId || null,
              assignedUser: assignedUser,
              status: bed.assignedUserId ? 'occupied' : 'available',
            };
          })
        );

        return {
          roomId: room._id.toString(),
          roomNumber: room.roomNumber,
          floor: room.floor,
          totalBeds: room.beds.length,
          activeBeds: room.beds.filter(b => b.isActive).length,
          occupiedBeds: room.beds.filter(b => b.assignedUserId).length,
          availableBeds: room.beds.filter(b => !b.assignedUserId && b.isActive).length,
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
    const query: any = {};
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
      isActive: boolean;
      assignedUserId: number | null;
      status: 'occupied' | 'available' | 'inactive';
    }> = [];

    for (const room of rooms) {
      for (const bed of room.beds) {
        allBedrooms.push({
          bedId: `${room._id.toString()}_${bed.bedNumber}`, // Unique identifier
          roomId: room._id.toString(),
          roomNumber: room.roomNumber,
          floor: room.floor,
          bedNumber: bed.bedNumber,
          isActive: bed.isActive,
          assignedUserId: bed.assignedUserId || null,
          status: !bed.isActive ? 'inactive' : bed.assignedUserId ? 'occupied' : 'available',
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
      available: allBedrooms.filter(b => b.status === 'available').length,
      inactive: allBedrooms.filter(b => b.status === 'inactive').length,
      bedrooms: allBedrooms,
    };
  }

  // Helper method to format room with user details
  private async formatRoomWithUserDetails(room: RoomDocument) {
    const bedsWithUserDetails = await Promise.all(
      room.beds.map(async (bed) => {
        if (bed.assignedUserId) {
          const user = await this.userModel.findOne({ enrollId: bed.assignedUserId.toString() }).exec();
          return {
            bedNumber: bed.bedNumber,
            isActive: bed.isActive,
            assignedUserId: bed.assignedUserId,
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
          isActive: bed.isActive,
          assignedUserId: bed.assignedUserId,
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

