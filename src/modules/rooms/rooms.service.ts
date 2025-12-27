import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as XLSX from 'xlsx';
import { Room, RoomDocument } from './entities/room.entity';
import { CreateRoomDto } from './dto/create-room.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';

@Injectable()
export class RoomsService {
  constructor(
    @InjectModel(Room.name) private roomModel: Model<RoomDocument>,
  ) {}

  // Parse Base64 Excel file and process rooms
  async uploadExcel(uploadExcelDto: UploadExcelDto) {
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

      for (const row of data as any[]) {
        try {
          // Map Excel columns to our schema
          const roomNumber = this.getFieldValue(row, ['Room Number', 'roomNumber', 'room_number', 'Room Number']);
          const floorStr = this.getFieldValue(row, ['Floor', 'floor']);

          // Validate required fields
          if (!roomNumber || !floorStr) {
            results.errors.push(`Row missing required fields: ${JSON.stringify(row)}`);
            continue;
          }

          // Convert floor to number
          const floor = parseInt(floorStr, 10);
          if (isNaN(floor)) {
            results.errors.push(`Invalid floor number in row: ${JSON.stringify(row)}`);
            continue;
          }

          const roomData: CreateRoomDto = {
            roomNumber: roomNumber,
            floor: floor,
          };

          // Check if room number exists
          const existingRoom = await this.roomModel.findOne({
            roomNumber: roomData.roomNumber,
          });

          if (existingRoom) {
            // Update existing room
            await this.roomModel.findByIdAndUpdate(existingRoom._id, roomData, {
              new: true,
            });
            results.updated++;
          } else {
            // Create new room
            await this.roomModel.create(roomData);
            results.created++;
          }
        } catch (error) {
          results.errors.push(`Error processing row: ${error.message}`);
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
    for (const key of possibleKeys) {
      if (row[key] !== undefined && row[key] !== null && row[key] !== '') {
        return String(row[key]).trim();
      }
    }
    return undefined;
  }

  // Get all rooms
  async findAll() {
    return this.roomModel.find().exec();
  }

  // Get room by room number
  async findByRoomNumber(roomNumber: string) {
    return this.roomModel.findOne({ roomNumber }).exec();
  }

  // Create a single room
  async create(createRoomDto: CreateRoomDto) {
    // Check if room number already exists
    const existing = await this.roomModel.findOne({
      roomNumber: createRoomDto.roomNumber,
    });

    if (existing) {
      // Update existing
      return this.roomModel.findByIdAndUpdate(existing._id, createRoomDto, {
        new: true,
      });
    }

    // Create new
    return this.roomModel.create(createRoomDto);
  }

  // Update room
  async update(id: string, updateData: Partial<CreateRoomDto>) {
    const updatedRoom = await this.roomModel.findByIdAndUpdate(id, updateData, { new: true }).exec();
    if (!updatedRoom) {
      throw new NotFoundException(`Room with ID ${id} not found`);
    }
    return updatedRoom;
  }

  // Delete room
  async remove(id: string) {
    const room = await this.roomModel.findById(id).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${id} not found`);
    }
    await this.roomModel.findByIdAndDelete(id).exec();
    return {
      status: 'success',
      message: `Room ${room.roomNumber} deleted successfully`,
    };
  }
}

