import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Attendance, AttendanceDocument } from './entities/attendance.entity';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { BulkCreateAttendanceDto } from './dto/bulk-create-attendance.dto';
import { Device, DeviceDocument } from '../devices/entities/device.entity';
import { Room, RoomDocument } from '../rooms/entities/room.entity';
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';
import { Employee, EmployeeDocument } from '../employees/entities/employee.entity';
import { ClientPass, ClientPassDocument } from '../passes/entities/client-pass.entity';

@Injectable()
export class AttendanceService {
  private readonly logger = new Logger(AttendanceService.name);

  constructor(
    @InjectModel(Attendance.name) private attendanceModel: Model<AttendanceDocument>,
    @InjectModel(Device.name) private deviceModel: Model<DeviceDocument>,
    @InjectModel(Room.name) private roomModel: Model<RoomDocument>,
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
    @InjectModel(Employee.name) private employeeModel: Model<EmployeeDocument>,
    @InjectModel(ClientPass.name) private clientPassModel: Model<ClientPassDocument>,
  ) { }

  // Helper method to convert shelterId string to ObjectId for attendance queries
  private convertShelterIdToObjectId(shelterId: string): Types.ObjectId | string {
    if (Types.ObjectId.isValid(shelterId)) {
      return new Types.ObjectId(shelterId);
    }
    return shelterId;
  }

  // Helper method to convert numeric bed suffix to letter (e.g., "201-1" -> "201-A")
  private convertBedNumberToLetter(bedNumber: string): string {
    if (!bedNumber) return bedNumber;
    // Check if bed number matches pattern like "201-1", "201-2", etc.
    const match = bedNumber.match(/^(.+)-(\d+)$/);
    if (match) {
      const roomPart = match[1]; // e.g., "201"
      const numericSuffix = parseInt(match[2], 10); // e.g., 1, 2, 3

      // Convert number to letter (1 -> A, 2 -> B, 3 -> C, etc.)
      if (numericSuffix >= 1 && numericSuffix <= 26) {
        const letter = String.fromCharCode(64 + numericSuffix); // 65 is 'A', so 64 + 1 = 'A'
        return `${roomPart}-${letter}`;
      }
    }
    // If pattern doesn't match or number is out of range, return original
    return bedNumber;
  }


  /**
   * Get pass-based flag for an attendance record: if a pass exists for this date with time window (e.g. 9–10),
   * compare attendance time to window → 'onTime' | 'early' | 'late' | null (no matching pass).
   */
  private getPassFlagForAttendance(
    recordObj: any,
    record: any,
    passes: any[],
    shelterIdStr: string,
  ): 'onTime' | 'early' | 'late' | null {
    let attDate: Date;
    if (recordObj.arriveTime && typeof recordObj.arriveTime === 'number') {
      attDate = new Date(recordObj.arriveTime);
    } else if (recordObj.arriveTimeStr && typeof recordObj.arriveTimeStr === 'string') {
      const m = recordObj.arriveTimeStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
      if (!m) return null;
      attDate = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10), parseInt(m[4], 10), parseInt(m[5], 10), parseInt(m[6], 10));
    } else {
      return null;
    }
    const attDateStr = `${attDate.getFullYear()}-${String(attDate.getMonth() + 1).padStart(2, '0')}-${String(attDate.getDate()).padStart(2, '0')}`;
    const attTimeMinutes = attDate.getHours() * 60 + attDate.getMinutes();

    for (const pass of passes) {
      const passShelterStr = pass.shelterId?.toString?.() || pass.shelterId;
      if (passShelterStr !== shelterIdStr) continue;

      const passStart = new Date(pass.startDate);
      const passEnd = new Date(pass.endDate);
      const passStartStr = `${passStart.getFullYear()}-${String(passStart.getMonth() + 1).padStart(2, '0')}-${String(passStart.getDate()).padStart(2, '0')}`;
      const passEndStr = `${passEnd.getFullYear()}-${String(passEnd.getMonth() + 1).padStart(2, '0')}-${String(passEnd.getDate()).padStart(2, '0')}`;
      if (attDateStr < passStartStr || attDateStr > passEndStr) continue;

      const enrollMatch = pass.enrollId != null && record.enrollId != null && Number(pass.enrollId) === Number(record.enrollId);
      const clientName = pass.clientId?.fullName?.trim?.()?.toLowerCase?.();
      const staffName = record.staffName?.trim?.()?.toLowerCase?.();
      const nameMatch = !!clientName && !!staffName && clientName === staffName;
      if (!enrollMatch && !nameMatch) continue;

      const [startH, startM] = (pass.startTime || '00:00').split(':').map(Number);
      const [endH, endM] = (pass.endTime || '23:59').split(':').map(Number);
      const startMinutes = startH * 60 + startM;
      const endMinutes = endH * 60 + endM;

      if (attTimeMinutes < startMinutes) return 'early';
      if (attTimeMinutes > endMinutes) return 'late';
      return 'onTime';
    }
    return null;
  }

  // Helper function to normalize date to YYYY-MM-DD format
  // Accepts: MM/DD/YYYY, DD/MM/YYYY, or YYYY-MM-DD
  private normalizeDate(dateStr: string): string {
    if (!dateStr) return dateStr;

    // If already in YYYY-MM-DD format, return as is
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return dateStr;
    }

    // Handle MM/DD/YYYY or DD/MM/YYYY format
    if (dateStr.includes('/')) {
      const parts = dateStr.split('/');
      if (parts.length === 3) {
        const part1 = parseInt(parts[0], 10);
        const part2 = parseInt(parts[1], 10);
        const year = parseInt(parts[2], 10);

        // Determine format: if first part > 12, it's DD/MM/YYYY, otherwise MM/DD/YYYY
        if (part1 > 12 && part2 <= 12) {
          // DD/MM/YYYY format: part1 is day, part2 is month
          const day = part1;
          const month = part2;
          return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        } else if (part1 <= 12 && part2 <= 31) {
          // MM/DD/YYYY format: part1 is month, part2 is day
          const month = part1;
          const day = part2;
          return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        }
      }
    }

    // Try to parse as Date object (handles ISO format and other standard formats)
    const date = new Date(dateStr);
    if (!isNaN(date.getTime())) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }

    // If all parsing fails, return original string
    this.logger.warn(`Could not normalize date format: ${dateStr}`);
    return dateStr;
  }



  // Create single attendance record
  // NOTE: If series is provided, shelterId will be automatically set from the device
  async create(createAttendanceDto: CreateAttendanceDto): Promise<Attendance> {
    // If series is provided but shelterId is not, look up shelterId from device
    if (createAttendanceDto.series && !createAttendanceDto.shelterId) {
      const series = createAttendanceDto.series.trim();
      const device = await this.deviceModel.findOne({ series }).exec();
      if (device && device.shelterId) {
        createAttendanceDto.shelterId = device.shelterId.toString();
        this.logger.log(`Auto-set shelterId ${createAttendanceDto.shelterId} from device series ${series}`);
      } else {
        this.logger.warn(`Device with series ${series} not found or has no shelterId`);
      }
    }

    // Check if record with same id exists, update if exists
    const existing = await this.attendanceModel.findOne({ id: createAttendanceDto.id });
    if (existing) {
      const updated = await this.attendanceModel.findByIdAndUpdate(existing._id, createAttendanceDto, {
        new: true,
      });
      if (!updated) {
        throw new Error('Failed to update attendance record');
      }
      return updated;
    }
    return this.attendanceModel.create(createAttendanceDto);
  }

  // Bulk create attendance records
  // NOTE: If series is provided, shelterId will be automatically set from the device
  async bulkCreate(bulkCreateDto: BulkCreateAttendanceDto) {
    // Get all devices and create a map of series -> shelterId and series -> machineType for efficient lookup
    const devices = await this.deviceModel.find({}).exec();
    const seriesToShelterMap = new Map<string, string>();
    const seriesToMachineTypeMap = new Map<string, string>();
    devices.forEach(device => {
      if (device.series && device.shelterId) {
        seriesToShelterMap.set(device.series, device.shelterId.toString());
      }
      if (device.series && device.machineType) {
        seriesToMachineTypeMap.set(device.series, device.machineType);
      }
    });

    const results = {
      created: 0,
      updated: 0,
      errors: [] as string[],
    };

    for (const attendanceData of bulkCreateDto.rows) {
      try {
        // If series is provided but shelterId is not, look up shelterId from device map
        if (attendanceData.series && !attendanceData.shelterId) {
          const series = attendanceData.series.trim();
          const shelterId = seriesToShelterMap.get(series);
          if (shelterId) {
            attendanceData.shelterId = shelterId;
          } else {
            this.logger.warn(`Device with series ${series} not found or has no shelterId for attendance ID ${attendanceData.id}`);
          }
        }

        // Check if record with same ID already exists (duplicate check)
        const existing = await this.attendanceModel.findOne({ id: attendanceData.id });
        if (existing) {
          // Duplicate found - UPDATE existing record instead of creating new one
          await this.attendanceModel.findByIdAndUpdate(existing._id, attendanceData, {
            new: true,
          });
          results.updated++;
        } else {
          // New record - CREATE it
          await this.attendanceModel.create(attendanceData);
          results.created++;
        }
      } catch (error) {
        results.errors.push(`Error processing record ID ${attendanceData.id}: ${error.message}`);
      }
    }

    return {
      message: 'Attendance records processed successfully',
      results,
    };
  }

  // Get all attendance records with pagination (filtered by shelterId and various filters)
  // NOTE: shelterId comes from the authenticated user's token
  // Filtering logic:
  // 1. If attendance has shelterId set -> filter by shelterId
  // 2. If attendance has series -> check if series belongs to a device owned by this shelter
  // 3. If machineType provided -> filter by devices with that machineType
  // 4. If machineFor provided -> filter by devices with that machineFor
  // This ensures attendance is shown even if shelterId wasn't set during creation
  async findAll(filters: {
    page?: number;
    limit?: number;
    shelterId?: string;
    startDate?: string;
    endDate?: string;
    machineType?: string;
    machineFor?: string;
    enrollId?: number;
    clientName?: string;
    checkIn?: number; // 0 = arrival, 1 = departure
    series?: string;
    bedNumber?: string;
    roomId?: string; // Filter by room ID
    source?: string; // 'manual' or 'automatic'
    atten?: boolean; // Filter: exclude meal-related remarks (Breakfast, Lunch, Dinner)
    meals?: boolean; // Filter: only show meal-related remarks (Breakfast, Lunch, Dinner)
    remark?: string; // Filter by specific remark: Breakfast, Lunch, or Dinner
    roomNumber?: string; // Filter by room number
  }) {
    const page = filters.page || 1;
    const limit = filters.limit || 10;
    const skip = (page - 1) * limit;
    const query: any = {};

    if (filters.shelterId) {
      // Convert shelterId string to ObjectId for proper query matching
      const shelterObjectId = Types.ObjectId.isValid(filters.shelterId)
        ? new Types.ObjectId(filters.shelterId)
        : filters.shelterId;

      // If source='manual', manual records don't have series, so filter ONLY by shelterId (from room)
      // IMPORTANT: We filter by shelterId (room's shelter), NOT by createdById (creator's shelter)
      // This ensures records are filtered by the room's shelter, not by who created them
      // Example: If "Lantern Community Services" creates a record for a room in "Downtown Shelter2",
      // we should only show it when filtering for "Downtown Shelter2", not for "Lantern Community Services"
      if (filters.source === 'manual') {
        // Manual records: filter ONLY by shelterId (from room) - this is the correct shelter
        // Use $in to match both ObjectId and string formats, ensuring we only get records for this exact shelter
        query.shelterId = {
          $in: [
            shelterObjectId,
            filters.shelterId,
            shelterObjectId.toString(),
            String(shelterObjectId),
          ].filter(Boolean) // Remove any null/undefined values
        };
        this.logger.log(`Filtering MANUAL attendance by shelterId ${filters.shelterId} (ObjectId: ${shelterObjectId}) - filtering by room's shelter only (strict match)`);
      } else {
        // Automatic records or all records: filter by shelterId OR series from devices
        // Build device query - filter by shelterId and optionally by machineType and machineFor
        // Handle both ObjectId and string formats for shelterId
        const deviceQuery: any = {
          $or: [
            { shelterId: shelterObjectId },
            { shelterId: filters.shelterId },
            { shelterId: shelterObjectId.toString() },
          ]
        };

        // Add machineType and machineFor filters if provided (MongoDB will AND these with the $or)
        if (filters.machineType) {
          deviceQuery.machineType = filters.machineType;
        }
        if (filters.machineFor) {
          // Case-insensitive match for machineFor
          deviceQuery.machineFor = { $regex: new RegExp(`^${filters.machineFor}$`, 'i') };
        }

        // Get all devices belonging to this shelter (and matching machineType/machineFor if provided)
        const devices = await this.deviceModel.find(deviceQuery).exec();
        // Get all series numbers - include both original and trimmed versions for matching
        const deviceSeries = devices
          .map(d => d.series)
          .filter(s => s && s !== '');

        // Also create trimmed versions for matching
        const deviceSeriesTrimmed = deviceSeries.map(s => s.trim());
        // Combine both to handle any whitespace issues
        const allSeries = [...new Set([...deviceSeries, ...deviceSeriesTrimmed])];

        const machineTypeInfo = filters.machineType ? ` with machineType "${filters.machineType}"` : '';
        const machineForInfo = filters.machineFor ? ` with machineFor "${filters.machineFor}"` : '';
        this.logger.log(`Shelter ${filters.shelterId} has ${devices.length} devices${machineTypeInfo}${machineForInfo} with series: ${deviceSeries.join(', ')}`);

        if (allSeries.length > 0) {
          // If machineFor or machineType filter is provided, filter by series OR shelterId
          // This ensures we get all attendance records for the shelter, even if series doesn't match
          if (filters.machineFor || filters.machineType) {
            // Filter by series from matching devices OR by shelterId directly (handle both ObjectId and string formats)
            // This handles cases where attendance records have shelterId set but series might not match
            // Manual records don't have series, so they need to match by shelterId
            query.$or = [
              { series: { $in: allSeries } },
              { shelterId: shelterObjectId },
              { shelterId: filters.shelterId },
              { shelterId: shelterObjectId.toString() },
            ];
            this.logger.log(`Filtering attendance by series in [${allSeries.join(', ')}] OR shelterId ${filters.shelterId} (multiple formats)${machineTypeInfo}${machineForInfo}`);
          } else {
            // Normal filtering: show attendance by shelterId OR series OR createdById (for manual records)
            // Handle both ObjectId and string formats for shelterId to include manual records
            // Manual records don't have series, so they need to match by createdById (shelter that created it) or shelterId
            // Use $or to match shelterId (both formats) OR createdById (for manual records) OR series (for machine records)
            query.$or = [
              { createdById: shelterObjectId }, // createdById ObjectId format (for manual records created by this shelter)
              { createdById: filters.shelterId }, // createdById string format (for manual records created by this shelter)
              { shelterId: shelterObjectId }, // shelterId ObjectId format (for backward compatibility)
              { shelterId: filters.shelterId }, // shelterId string format (for backward compatibility)
              { series: { $in: allSeries } }, // Machine records via series
            ];
            this.logger.log(`Filtering attendance by createdById/shelterId ${filters.shelterId} (ObjectId: ${shelterObjectId}, string: ${filters.shelterId}) OR series in [${allSeries.join(', ')}]`);
          }
        } else {
          this.logger.warn(`No devices found for shelter ${filters.shelterId}${machineTypeInfo}${machineForInfo}`);
          // If no devices found, still allow matching by createdById (for manual records) or shelterId directly
          // This handles cases where attendance records have shelterId set but no devices exist
          // Manual records will match here since they have createdById (shelter that created them) or shelterId
          query.$or = [
            { createdById: shelterObjectId }, // createdById ObjectId format (for manual records)
            { createdById: filters.shelterId }, // createdById string format (for manual records)
            { shelterId: shelterObjectId }, // shelterId ObjectId format (for backward compatibility)
            { shelterId: filters.shelterId }, // shelterId string format (for backward compatibility)
          ];
          this.logger.log(`No devices found, filtering by createdById/shelterId ${filters.shelterId} directly (ObjectId: ${shelterObjectId}, string: ${filters.shelterId})`);
        }
      }

      // For manual records, also log a test query to see what's in the database
      if (filters.source === 'manual') {
        const testQuery = { source: 'manual', shelterId: shelterObjectId };
        const testCount = await this.attendanceModel.countDocuments(testQuery);
        this.logger.log(`DEBUG: Manual records with shelterId=${shelterObjectId} (ObjectId): ${testCount} found`);

        const testQuery2 = { source: 'manual', shelterId: filters.shelterId };
        const testCount2 = await this.attendanceModel.countDocuments(testQuery2);
        this.logger.log(`DEBUG: Manual records with shelterId=${filters.shelterId} (string): ${testCount2} found`);

        // Also check without date filter
        if (filters.startDate && filters.endDate) {
          const testQuery3 = { source: 'manual', shelterId: shelterObjectId };
          const testCount3 = await this.attendanceModel.countDocuments(testQuery3);
          this.logger.log(`DEBUG: Manual records with shelterId=${shelterObjectId} (no date filter): ${testCount3} found`);
        }
      }
    }

    // Filter by enrollId
    if (filters.enrollId) {
      query.enrollId = filters.enrollId;
    }

    // Filter by client name (staffName)
    if (filters.clientName) {
      query.staffName = { $regex: filters.clientName, $options: 'i' }; // Case-insensitive search
    }

    // Filter by series - this should filter directly from attendance table
    if (filters.series) {
      query.series = filters.series.trim();
    }

    // Filter by arrival/departure (inout: 0 = arrival, 1 = departure)
    if (filters.checkIn !== undefined) {
      query.inout = filters.checkIn;
    }

    // Filter by source (manual or automatic)
    // Note: This will be moved to $and when combining with date filter if $or exists
    if (filters.source) {
      query.source = filters.source;
      this.logger.log(`Filtering by source: ${filters.source}`);
    }

    // Filter by remark (meals/atten/remark)
    // Meal-related remarks: Breakfast, Lunch, Dinner (case-insensitive)
    const normalizedRemark = filters.remark?.trim();
    const validRemarks = ['breakfast', 'lunch', 'dinner', 'curfew'];
    const remarkMatch = normalizedRemark && validRemarks.includes(normalizedRemark.toLowerCase());

    if (remarkMatch) {
      // Filter by specific remark: match if remark contains the keyword (e.g. remark=Curfew matches "Late curfew", "Curfew")
      const escaped = normalizedRemark!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.remark = { $regex: new RegExp(escaped, 'i') };
      this.logger.log(`Filtering by remark (contains): "${normalizedRemark}"`);
    } else if (filters.meals) {
      // Only show records with meal-related remarks (remark must exist and match)
      query.remark = {
        $regex: /breakfast|lunch|dinner/i, // Case-insensitive match for Breakfast, Lunch, Dinner
      };
      this.logger.log(`Filtering by meals: only showing records with meal-related remarks (Breakfast, Lunch, Dinner)`);
    } else if (filters.atten) {
      // Exclude records with meal-related remarks
      // Use $or to include records where remark doesn't exist, is null, or doesn't match meal patterns
      // This will be combined with existing $or conditions using $and if needed
      const remarkFilter = {
        $or: [
          { remark: { $exists: false } }, // No remark field
          { remark: null }, // Remark is null
          { remark: '' }, // Remark is empty string
          {
            remark: {
              $not: {
                $regex: /breakfast|lunch|dinner/i, // Case-insensitive: exclude Breakfast, Lunch, Dinner
              },
            },
          },
        ],
      };

      // If we already have $or from shelterId filtering, combine with $and
      if (query.$or && query.$or.length > 0) {
        if (!query.$and) {
          query.$and = [];
        }
        query.$and.push({ $or: query.$or }, remarkFilter);
        delete query.$or;
      } else {
        // No existing $or, add remark filter directly
        Object.assign(query, remarkFilter);
      }
      this.logger.log(`Filtering by atten: excluding records with meal-related remarks (Breakfast, Lunch, Dinner)`);
    }

    // Filter by bed number - find all beds with matching bedNumber and get their assigned enrollIds
    // For automatic records: filter by enrollIds from beds
    // For manual records: filter by bedNumber field directly in attendance record
    let bedNumberEnrollIds: number[] = [];
    const normalizedBedNumber = filters.bedNumber ? filters.bedNumber.trim() : null;

    if (normalizedBedNumber) {
      const roomQuery: any = {};
      if (filters.shelterId) {
        roomQuery.shelterId = Types.ObjectId.isValid(filters.shelterId)
          ? new Types.ObjectId(filters.shelterId)
          : filters.shelterId;
      }
      // Also filter by roomId if provided
      if (filters.roomId) {
        roomQuery._id = filters.roomId;
      }

      // Find all rooms with beds matching the bed number
      const roomsWithBed = await this.roomModel.find(roomQuery).exec();
      const matchingEnrollIds = new Set<number>();
      let matchingRoomNumber: string | null = null;

      roomsWithBed.forEach(room => {
        room.beds.forEach(bed => {
          // Case-insensitive and trimmed comparison
          if (bed.bedNumber && bed.bedNumber.trim().toLowerCase() === normalizedBedNumber.toLowerCase()) {
            const eid = bed.assignedUserId != null ? Number(bed.assignedUserId) : NaN;
            if (!isNaN(eid)) {
              matchingEnrollIds.add(eid);
            }
            // Store roomNumber for manual record filtering
            if (!matchingRoomNumber) {
              matchingRoomNumber = room.roomNumber;
            }
          }
        });
      });

      bedNumberEnrollIds = Array.from(matchingEnrollIds);

      // Build query conditions for bedNumber filter
      const bedNumberConditions: any[] = [];

      // Condition 1: Automatic records - filter by enrollIds from beds
      if (bedNumberEnrollIds.length > 0) {
        bedNumberConditions.push({
          enrollId: { $in: bedNumberEnrollIds },
          source: { $ne: 'manual' } // Automatic records
        });
      }

      // Condition 2: Manual records - filter by bedNumber field directly
      const manualBedCondition: any = {
        source: 'manual',
        bedNumber: { $regex: new RegExp(`^${normalizedBedNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } // Case-insensitive regex
      };

      // If roomId is provided, also filter by roomNumber for manual records
      if (filters.roomId && matchingRoomNumber) {
        manualBedCondition.roomNumber = matchingRoomNumber;
      }

      bedNumberConditions.push(manualBedCondition);

      if (bedNumberConditions.length > 0) {
        // If we already have an enrollId filter, we need to handle it carefully
        if (query.enrollId) {
          // If enrollId is specified, only use automatic records condition
          if (bedNumberEnrollIds.length > 0 && bedNumberEnrollIds.includes(query.enrollId as number)) {
            // Keep the enrollId filter and add source condition
            const andConditions: any[] = [
              { enrollId: query.enrollId },
              { source: { $ne: 'manual' } }
            ];
            if (query.$and) {
              query.$and.push(...andConditions);
            } else {
              query.$and = andConditions;
            }
            delete query.enrollId;
          } else {
            // EnrollId doesn't match any bed enrollIds, but might be manual record
            // Use $or to include both automatic (if enrollId matches) and manual records
            const orConditions: any[] = [manualBedCondition];
            if (bedNumberEnrollIds.length > 0 && bedNumberEnrollIds.includes(query.enrollId as number)) {
              orConditions.push({
                enrollId: query.enrollId,
                source: { $ne: 'manual' }
              });
            }
            if (query.$or) {
              // Combine with existing $or
              query.$or = [...query.$or, ...orConditions];
            } else {
              query.$or = orConditions;
            }
            delete query.enrollId;
          }
        } else {
          // Use $or to combine automatic and manual record conditions
          if (query.$or) {
            // If $or already exists, we need to combine properly
            // Create a new $and that includes existing $or and bedNumber $or
            const existingOr = { $or: query.$or };
            delete query.$or;
            if (query.$and) {
              query.$and.push(existingOr, { $or: bedNumberConditions });
            } else {
              query.$and = [existingOr, { $or: bedNumberConditions }];
            }
          } else {
            query.$or = bedNumberConditions;
          }
        }
        this.logger.log(`Filtering by bedNumber "${normalizedBedNumber}" - found ${bedNumberEnrollIds.length} matching enrollIds for automatic records, plus manual records with bedNumber="${normalizedBedNumber}"`);
      } else {
        // No beds found with this bedNumber, return empty result
        this.logger.log(`No beds found with bedNumber "${normalizedBedNumber}"`);
        query.enrollId = -999999; // Impossible value to return no results
      }
    }

    // Filter by roomNumber (standalone - when no bedNumber is provided)
    // For manual records: filter by roomNumber field directly
    // For automatic records: get all enrollIds from beds in that room
    if (filters.roomId && !normalizedBedNumber) {
      const roomForFilter = await this.roomModel.findById(filters.roomId).exec();
      if (roomForFilter) {
        const roomEnrollIds = roomForFilter.beds
          .map(bed => bed.assignedUserId != null ? Number(bed.assignedUserId) : NaN)
          .filter(id => !isNaN(id));

        const roomNumberConditions: any[] = [];

        // Manual records: filter by roomNumber field
        roomNumberConditions.push({
          source: 'manual',
          roomNumber: { $regex: new RegExp(`^${roomForFilter.roomNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
        });

        // Automatic records: filter by enrollIds of beds in this room
        if (roomEnrollIds.length > 0) {
          roomNumberConditions.push({
            enrollId: { $in: roomEnrollIds },
            source: { $ne: 'manual' },
          });
        }

        if (query.$or) {
          const existingOr = { $or: query.$or };
          delete query.$or;
          query.$and = query.$and ? [...query.$and, existingOr, { $or: roomNumberConditions }] : [existingOr, { $or: roomNumberConditions }];
        } else {
          query.$or = roomNumberConditions;
        }

        this.logger.log(`Filtering by roomId "${filters.roomId}" (room ${roomForFilter.roomNumber}) - ${roomEnrollIds.length} enrollIds for automatic records`);
      } else {
        // Room not found: return no results
        this.logger.log(`Room with id "${filters.roomId}" not found`);
        query.enrollId = -999999;
      }
    }

    // Add date range filter if provided - use arriveTime timestamp for accurate filtering
    if (filters.startDate && filters.endDate) {
      // Normalize dates to YYYY-MM-DD format (handles MM/DD/YYYY, DD/MM/YYYY, etc.)
      const normalizedStartDate = this.normalizeDate(filters.startDate);
      const normalizedEndDate = this.normalizeDate(filters.endDate);

      // Convert dates to LOCAL timezone timestamps (milliseconds)
      // This ensures same-day queries work correctly regardless of timezone
      // Start of day: YYYY-MM-DD 00:00:00 local time
      // End of day: YYYY-MM-DD 23:59:59.999 local time
      const startDateLocal = new Date(`${normalizedStartDate}T00:00:00`);
      const endDateLocal = new Date(`${normalizedEndDate}T23:59:59.999`);

      const startTimestamp = startDateLocal.getTime();
      const endTimestamp = endDateLocal.getTime();

      // Also keep arriveTimeStr filter for backward compatibility (in case some records don't have arriveTime yet)
      const startDateStr = normalizedStartDate.length === 10 ? `${normalizedStartDate} 00:00:00` : normalizedStartDate;
      const endDateStr = normalizedEndDate.length === 10 ? `${normalizedEndDate} 23:59:59` : normalizedEndDate;
      // Filter by both arriveTime (timestamp) and arriveTimeStr (for records that might not have timestamp yet)
      const dateFilter: any = {
        $or: [
          // Primary filter: use timestamp if available
          {
            arriveTime: {
              $gte: startTimestamp,
              $lte: endTimestamp,
            },
          },
          // Fallback: use string format for records without timestamp
          {
            $and: [
              { arriveTime: { $exists: false } },
              {
                arriveTimeStr: {
                  $gte: startDateStr,
                  $lte: endDateStr,
                },
              },
            ],
          },
        ],
      };

      // Combine date filter with existing query conditions
      // If we already have $and, add date filter to it
      if (query.$and && Array.isArray(query.$and)) {
        query.$and.push(dateFilter);
        // Also move remark filter to $and if it exists at root level
        if (query.remark) {
          query.$and.push({ remark: query.remark });
          delete query.remark;
        }
      }
      // If we have $or, combine with date filter using $and
      else if (query.$or && query.$or.length > 0) {
        const orFilter = { $or: query.$or };
        delete query.$or;
        // Build $and array with all conditions
        const andConditions: any[] = [orFilter, dateFilter];
        // Add other direct filters to $and if they exist
        if (query.enrollId) {
          andConditions.push({ enrollId: query.enrollId });
          delete query.enrollId;
        }
        if (query.staffName) {
          andConditions.push({ staffName: query.staffName });
          delete query.staffName;
        }
        if (query.series) {
          andConditions.push({ series: query.series });
          delete query.series;
        }
        if (query.inout !== undefined) {
          andConditions.push({ inout: query.inout });
          delete query.inout;
        }
        if (query.source) {
          andConditions.push({ source: query.source });
          delete query.source;
        }
        if (query.shelterId) {
          // If shelterId is already an ObjectId, keep it as is; otherwise convert
          const shelterIdValue = query.shelterId instanceof Types.ObjectId
            ? query.shelterId
            : this.convertShelterIdToObjectId(query.shelterId);
          andConditions.push({ shelterId: shelterIdValue });
          delete query.shelterId;
        }
        if (query.remark) {
          andConditions.push({ remark: query.remark });
          delete query.remark;
        }
        // Also check if remark filter is in $and (from atten filter)
        if (query.$and) {
          // remark filter might already be in $and, so merge them
          andConditions.push(...query.$and);
          delete query.$and;
        }
        query.$and = andConditions;
      } else {
        // No $or or $and, check if we have other conditions that need $and
        const hasOtherConditions = query.enrollId || query.staffName || query.series ||
          query.inout !== undefined || query.source || query.shelterId || query.remark || query.$and;
        if (hasOtherConditions) {
          const andConditions: any[] = [dateFilter];
          if (query.enrollId) {
            andConditions.push({ enrollId: query.enrollId });
            delete query.enrollId;
          }
          if (query.staffName) {
            andConditions.push({ staffName: query.staffName });
            delete query.staffName;
          }

          if (query.series) {
            andConditions.push({ series: query.series });
            delete query.series;
          }

          if (query.inout !== undefined) {
            andConditions.push({ inout: query.inout });
            delete query.inout;
          }

          if (query.source) {
            andConditions.push({ source: query.source });
            delete query.source;
          }

          if (query.shelterId) {
            // If shelterId is already an ObjectId, keep it as is; otherwise convert
            const shelterIdValue = query.shelterId instanceof Types.ObjectId
              ? query.shelterId
              : this.convertShelterIdToObjectId(query.shelterId);
            andConditions.push({ shelterId: shelterIdValue });
            delete query.shelterId;
          }

          if (query.remark) {
            andConditions.push({ remark: query.remark });
            delete query.remark;
          }
          query.$and = andConditions;
        } else {
          // Just date filter, add directly (when no other conditions exist)
          // Merge dateFilter into query (dateFilter has $or structure)
          Object.assign(query, dateFilter);
        }
      }
      this.logger.log(`Date filter (local timestamps): ${startTimestamp} (${startDateLocal.toISOString()}) to ${endTimestamp} (${endDateLocal.toISOString()})`);
      this.logger.log(`Date filter (string fallback): ${startDateStr} to ${endDateStr}`);
    }

    // If we have $or for shelterId and source filter, ensure source is in $and (not just at root level)
    // This ensures source filter applies to all records in the $or
    // Also, if source='manual', we need to make sure manual records (which don't have series) are included
    // Check both: if $or exists at root, or if $and contains an $or (after date filter combination)
    if (query.$or && query.source) {
      // Move source to $and to ensure it applies to all $or conditions
      if (!query.$and) {
        query.$and = [];
      }
      query.$and.push({ source: query.source });
      delete query.source;
      this.logger.log(`Moved source filter to $and to apply to all $or conditions`);
    } else if (query.$and && query.source) {
      // Check if $and contains an $or (from date filter combination)
      const hasOrInAnd = query.$and.some((condition: any) => condition.$or);
      if (hasOrInAnd) {
        // $or is inside $and, so source should also be in $and
        query.$and.push({ source: query.source });
        delete query.source;
        this.logger.log(`Moved source filter to $and (which contains $or from date filter)`);
      }
    } else if (query.source && !query.$or && !query.$and) {
      // If we have source filter but no $or or $and, it's already at root level which is fine
      this.logger.log(`Source filter applied at root level: ${query.source}`);
    }

    this.logger.log(`Final query: ${JSON.stringify(query, null, 2)}`);

    // Sort by arriveTime timestamp (descending for latest first), fallback to arriveTimeStr if timestamp not available
    const [rows, total] = await Promise.all([
      this.attendanceModel.find(query)
        .sort({
          arriveTime: -1,  // Primary sort: timestamp (latest first)
          arriveTimeStr: -1  // Fallback sort: string format (for records without timestamp)
        })
        .skip(skip)
        .limit(limit)
        .exec(),
      this.attendanceModel.countDocuments(query).exec(),
    ]);

    this.logger.log(`Found ${total} attendance records, returning ${rows.length} on page ${page}`);

    // Get all unique series from attendance records (filter out undefined/null/empty)
    const seriesList = [...new Set(rows.map(r => r.series).filter((s): s is string => !!s && s.trim() !== ''))];

    // Fetch all devices matching these series (only if we have series to look up)
    // Also filter by machineFor if provided to ensure device's machineFor matches (case-insensitive)
    const deviceQuery: any = { series: { $in: seriesList } };
    if (filters.machineFor) {
      deviceQuery.machineFor = { $regex: new RegExp(`^${filters.machineFor}$`, 'i') };
    }
    const devices = seriesList.length > 0
      ? await this.deviceModel.find(deviceQuery).exec()
      : [];

    // Create a map of series -> device info
    const seriesToDeviceMap = new Map<string, any>();
    devices.forEach(device => {
      if (device.series) {
        const series = device.series.trim();
        seriesToDeviceMap.set(series, {
          machineName: device.name,
          machineType: device.machineType,
          machineFor: device.machineFor,
          location: device.location,
        });
        // Also store original if different
        if (series !== device.series) {
          seriesToDeviceMap.set(device.series, {
            machineName: device.name,
            machineType: device.machineType,
            machineFor: device.machineFor,
            location: device.location,
          });
        }
      }
    });

    // Get all unique enrollIds from attendance records (filter out undefined/null/0)
    const enrollIds = [...new Set(rows.map(r => r.enrollId).filter((id): id is number => !!id && id !== 0))];

    // Fetch all rooms and find beds assigned to these enrollIds
    // Filter by shelterId if provided to only check beds in the same shelter
    // Also filter by roomId if provided
    const roomQuery: any = {};
    if (filters.shelterId) {
      roomQuery.shelterId = Types.ObjectId.isValid(filters.shelterId)
        ? new Types.ObjectId(filters.shelterId)
        : filters.shelterId;
    }
    if (filters.roomId) {
      roomQuery._id = filters.roomId;
    }
    const allRooms = await this.roomModel.find(roomQuery).exec();

    // Create a map of enrollId -> bed assignment info (including room details)
    // Normalize assignedUserId to number so we match attendance enrollId (handles string from DB)
    const enrollIdToBedMap = new Map<number, {
      roomNumber: string;
      bedNumber: string;
      roomId: string;
      floor: number;
    }>();
    allRooms.forEach(room => {
      room.beds.forEach(bed => {
        const eid = bed.assignedUserId != null ? Number(bed.assignedUserId) : NaN;
        if (!isNaN(eid) && enrollIds.includes(eid)) {
          enrollIdToBedMap.set(eid, {
            roomNumber: room.roomNumber,
            bedNumber: bed.bedNumber,
            roomId: room._id.toString(),
            floor: room.floor,
          });
        }
      });
    });

    // Get all unique shelterIds from attendance records
    const shelterIds = [...new Set(rows.map(r => r.shelterId).filter((id): id is any => !!id))];

    // Fetch shelters and create a map of shelterId -> shelterName
    const shelterMap = new Map<string, string>();
    if (shelterIds.length > 0) {
      const shelters = await this.shelterModel
        .find({ _id: { $in: shelterIds } })
        .select('_id name')
        .lean()
        .exec();
      shelters.forEach(shelter => {
        shelterMap.set(shelter._id.toString(), shelter.name);
      });
    }

    // Fetch passes for pass-based flag (onTime/early/late): date range from rows
    let passesForFlag: any[] = [];
    if (shelterIds.length > 0 && rows.length > 0) {
      const timestamps = rows
        .map(r => {
          if (r.arriveTime && typeof r.arriveTime === 'number') return r.arriveTime;
          if (r.arriveTimeStr && typeof r.arriveTimeStr === 'string') {
            const parts = r.arriveTimeStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (parts) return new Date(parseInt(parts[1], 10), parseInt(parts[2], 10) - 1, parseInt(parts[3], 10)).getTime();
          }
          return null;
        })
        .filter((t): t is number => t != null);
      if (timestamps.length > 0) {
        const minTs = Math.min(...timestamps);
        const maxTs = Math.max(...timestamps);
        const minDate = new Date(minTs);
        minDate.setHours(0, 0, 0, 0);
        const maxDate = new Date(maxTs);
        maxDate.setHours(23, 59, 59, 999);
        const shelterIdObjs = shelterIds.map(id => (Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : id));
        passesForFlag = await this.clientPassModel
          .find({
            shelterId: { $in: shelterIdObjs },
            endDate: { $gte: minDate },
            startDate: { $lte: maxDate },
          })
          .populate('clientId', 'fullName')
          .lean()
          .exec();
      }
    }

    // Add machine information and bed assignment to each attendance record
    // Also filter by machineFor if provided (to ensure device's machineFor matches)
    const rowsWithMachineInfo = rows
      .map(record => {
        const recordObj: any = record.toObject();

        // Ensure arriveTime timestamp is present as Unix timestamp (milliseconds) - convert from arriveTimeStr if needed
        // Note: arriveTimeStr is typically in IST (India Standard Time, UTC+5:30)
        if (recordObj.arriveTimeStr) {
          try {
            let dateObj: Date;

            // If arriveTime already exists, try to parse it first (might be ISO string or timestamp)
            if (recordObj.arriveTime) {
              // Check if it's already a number (timestamp)
              if (typeof recordObj.arriveTime === 'number') {
                // Already a timestamp, use it
                dateObj = new Date(recordObj.arriveTime);
              } else {
                // It's a string (ISO format), parse it
                dateObj = new Date(recordObj.arriveTime);
              }
            } else {
              // Convert arriveTimeStr (format: "YYYY-MM-DD HH:mm:ss") to Date
              // The time is likely in IST (UTC+5:30), so we need to parse it correctly
              const dateStr = recordObj.arriveTimeStr.trim();
              const parts = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/);

              if (parts) {
                const [, year, month, day, hour, minute, second] = parts;
                // Parse the date string as IST (UTC+5:30)
                // Create a date object treating the input as IST, then convert to UTC
                // IST offset: +5:30 = 5*60*60*1000 + 30*60*1000 = 19800000 ms
                const istOffsetMs = 5 * 60 * 60 * 1000 + 30 * 60 * 1000; // 19800000 ms
                // Create UTC date from the IST values
                const utcDate = new Date(
                  Date.UTC(
                    parseInt(year, 10),
                    parseInt(month, 10) - 1,
                    parseInt(day, 10),
                    parseInt(hour, 10),
                    parseInt(minute, 10),
                    parseInt(second, 10)
                  )
                );
                // Subtract IST offset to get actual UTC time
                dateObj = new Date(utcDate.getTime() - istOffsetMs);
              } else {
                // Fallback: try parsing as-is
                const fallbackStr = dateStr.replace(' ', 'T');
                dateObj = new Date(fallbackStr);
              }
            }

            // Convert to Unix timestamp in milliseconds (UTC)
            if (!isNaN(dateObj.getTime())) {
              recordObj.arriveTime = dateObj.getTime();
            }
          } catch (error) {
            this.logger.warn(`Failed to convert arriveTimeStr to timestamp for record ${recordObj.id}: ${error.message}`);
          }
        }

        // Remove any machineType from attendance record - we only use device machineType
        delete recordObj.machineType;

        // Get machine info from device lookup (only for automatic records with series)
        if (record.series) {
          const series = record.series.trim();
          const deviceInfo = seriesToDeviceMap.get(series) || seriesToDeviceMap.get(record.series);
          if (deviceInfo) {
            recordObj.machineName = deviceInfo.machineName;
            // Always use device machineType (arrival/departure) - ignore any machineType stored in attendance record
            recordObj.machineType = deviceInfo.machineType;
            recordObj.machineFor = deviceInfo.machineFor;
            recordObj.machineLocation = deviceInfo.location;
          }
        } else if (record.source === 'manual') {
          // For manual records, set machine info to indicate it's manually added
          recordObj.machineName = 'Manual Entry';
          recordObj.machineType = record.inout === 0 ? 'arrival' : 'departure'; // Based on inout field
          recordObj.machineFor = null; // Manual entries don't have machineFor
          recordObj.machineLocation = null;
        }

        // Add bed assignment information if enrollId exists and bed is assigned
        // For manual records, use roomNumber and bedNumber directly from the record
        // For automatic records, look up from bed assignments based on enrollId
        if (record.enrollId) {
          if (record.source === 'manual' && record.roomNumber && record.bedNumber) {
            // Manual record - use roomNumber and bedNumber directly from the record
            recordObj.assignedRoomNumber = record.roomNumber;
            // Convert bed number to letter format for display (e.g., "201-1" -> "201-A")
            recordObj.assignedBedNumber = this.convertBedNumberToLetter(record.bedNumber);
            // Try to find room details for manual records too
            const bedInfo = enrollIdToBedMap.get(record.enrollId);
            if (bedInfo) {
              recordObj.roomId = bedInfo.roomId;
              recordObj.floor = bedInfo.floor;
            }
          } else {
            // Automatic record - look up from bed assignments
            const bedInfo = enrollIdToBedMap.get(record.enrollId);
            if (bedInfo) {
              recordObj.assignedRoomNumber = bedInfo.roomNumber;
              // Convert bed number to letter format for display (e.g., "201-1" -> "201-A")
              recordObj.assignedBedNumber = this.convertBedNumberToLetter(bedInfo.bedNumber);
              recordObj.roomId = bedInfo.roomId;
              recordObj.floor = bedInfo.floor;
            }
          }
        }

        // Add source information (manual or automatic)
        recordObj.source = record.source || 'automatic';
        // Add clear indicator for manual entries
        recordObj.isManual = record.source === 'manual';
        recordObj.entryType = record.source === 'manual' ? 'Manual' : 'Automatic';

        // Add shelter name if shelterId exists
        let shelterName: string | null = null;
        if (record.shelterId) {
          const shelterIdStr = record.shelterId.toString();
          shelterName = shelterMap.get(shelterIdStr) || null;
          recordObj.shelterName = shelterName;
        } else {
          recordObj.shelterName = null;
        }

        // Add creator information for manual records
        if (record.source === 'manual') {
          recordObj.createdByType = record.createdByType || null;
          recordObj.createdById = record.createdById || null;
          recordObj.createdByName = record.createdByName || null;

          // For "Created By" display, show the shelter that owns the room (from shelterId)
          // This ensures consistency - records for a shelter show that shelter's name, not the creator's shelter
          if (shelterName) {
            recordObj.createdBy = `${shelterName} (shelter)`;
          } else if (record.createdByType === 'employee') {
            recordObj.createdBy = `Employee: ${record.createdByName || 'Unknown'}`;
          } else if (record.createdByType === 'shelter') {
            recordObj.createdBy = `${record.createdByName || 'Unknown'} (shelter)`;
          } else {
            recordObj.createdBy = record.createdByName || 'Unknown';
          }
        } else {
          recordObj.createdByType = null;
          recordObj.createdById = null;
          recordObj.createdByName = null;
          recordObj.createdBy = null;
        }

        // Pass-based flag: onTime (within pass window), early (before), late (after), or null (no pass)
        const recShelterStr = record.shelterId?.toString?.() || '';
        recordObj.passFlag = this.getPassFlagForAttendance(recordObj, record, passesForFlag, recShelterStr);

        return recordObj;
      })
      .filter(record => {
        // If machineFor filter is provided, only include records where device's machineFor matches
        // For manual records, machineFor is null, so skip this filter for manual records
        if (filters.machineFor && record.source !== 'manual') {
          // If record has no device info or machineFor doesn't match, exclude it
          if (!record.machineFor || record.machineFor.toLowerCase() !== filters.machineFor.toLowerCase()) {
            return false;
          }
        }

        // If machineType filter is provided, check if it matches
        if (filters.machineType) {
          const recordMachineType = record.machineType?.toLowerCase();
          const filterMachineType = filters.machineType.toLowerCase();

          // For manual records, machineType is based on inout (arrival/departure)
          // Map: arrival -> inout=0, departure -> inout=1
          if (record.source === 'manual') {
            // Manual records: check if inout matches the machineType
            if (filterMachineType === 'arrival' && record.inout !== 0) {
              return false;
            }
            if (filterMachineType === 'departure' && record.inout !== 1) {
              return false;
            }
          } else {
            // Automatic records: check machineType from device
            if (!recordMachineType || recordMachineType !== filterMachineType) {
              return false;
            }
          }
        }

        return true;
      });

    // If machineFor filter was applied after enrichment, we need to recalculate total
    // by counting all records that match the query and have the correct machineFor
    let finalTotal = total;
    if (filters.machineFor) {
      // Count how many records were filtered out on this page
      const filteredOutCount = rows.length - rowsWithMachineInfo.length;
      // This is an approximation - for exact count, we'd need to fetch all records
      // But since we're filtering by device series in the query, most should match
      // If we filtered out records, adjust total proportionally
      if (filteredOutCount > 0 && rows.length > 0) {
        // Estimate: if X% of this page was filtered, assume same % of total
        const filterRatio = rowsWithMachineInfo.length / rows.length;
        finalTotal = Math.ceil(total * filterRatio);
      }
    }

    return {
      total: finalTotal,
      rows: rowsWithMachineInfo,
      timezone: {
        filter: 'UTC',
        note: 'Date filtering uses UTC timestamps. arriveTimeStr is in IST (UTC+5:30) format.',
      },
    };
  }

  // Get attendance by staff ID (filtered by shelterId if provided)
  // Only shows attendance from machines belonging to the shelter (by series match)
  async findByStaffId(staffId: number, shelterId?: string) {
    const query: any = { staffId };
    if (shelterId) {
      // Get all devices belonging to this shelter
      const devices = await this.deviceModel.find({ shelterId }).exec();
      const deviceSeries = devices.map(d => d.series).filter(s => s);
      const shelterObjectId = this.convertShelterIdToObjectId(shelterId);

      if (deviceSeries.length > 0) {
        query.$or = [
          { shelterId: shelterObjectId },
          { series: { $in: deviceSeries } },
        ];
      } else {
        query.shelterId = shelterObjectId;
      }
    }
    return this.attendanceModel.find(query).sort({ arriveTimeStr: -1 }).exec();
  }

  // Get attendance by staff number (filtered by shelterId if provided)
  // Only shows attendance from machines belonging to the shelter (by series match)
  async findByStaffNumber(staffNumber: string, shelterId?: string) {
    const query: any = { staffNumber };
    if (shelterId) {
      // Get all devices belonging to this shelter
      const devices = await this.deviceModel.find({ shelterId }).exec();
      const deviceSeries = devices.map(d => d.series).filter(s => s);
      const shelterObjectId = this.convertShelterIdToObjectId(shelterId);

      if (deviceSeries.length > 0) {
        query.$or = [
          { shelterId: shelterObjectId },
          { series: { $in: deviceSeries } },
        ];
      } else {
        query.shelterId = shelterObjectId;
      }
    }
    return this.attendanceModel.find(query).sort({ arriveTimeStr: -1 }).exec();
  }

  // Get attendance by date range (filtered by shelterId if provided)
  // Only shows attendance from machines belonging to the shelter (by series match)
  async findByDateRange(startDate: string, endDate: string, shelterId?: string) {
    const query: any = {
      arriveTimeStr: {
        $gte: startDate,
        $lte: endDate,
      },
    };
    if (shelterId) {
      // Get all devices belonging to this shelter
      const devices = await this.deviceModel.find({ shelterId }).exec();
      const deviceSeries = devices.map(d => d.series).filter(s => s);
      const shelterObjectId = this.convertShelterIdToObjectId(shelterId);

      if (deviceSeries.length > 0) {
        query.$or = [
          { shelterId: shelterObjectId },
          { series: { $in: deviceSeries } },
        ];
      } else {
        query.shelterId = shelterObjectId;
      }
    }
    return this.attendanceModel
      .find(query)
      .sort({ arriveTimeStr: -1 })
      .exec();
  }

  // Get attendance by customer ID (filtered by shelterId if provided)
  // Only shows attendance from machines belonging to the shelter (by series match)
  async findByCustomerId(customerId: number, shelterId?: string) {
    const query: any = { customerId };
    if (shelterId) {
      // Get all devices belonging to this shelter
      const devices = await this.deviceModel.find({ shelterId }).exec();
      const deviceSeries = devices.map(d => d.series).filter(s => s);
      const shelterObjectId = this.convertShelterIdToObjectId(shelterId);

      if (deviceSeries.length > 0) {
        query.$or = [
          { shelterId: shelterObjectId },
          { series: { $in: deviceSeries } },
        ];
      } else {
        query.shelterId = shelterObjectId;
      }
    }
    return this.attendanceModel.find(query).sort({ arriveTimeStr: -1 }).exec();
  }

  // Backfill shelterId for existing attendance records that have series but no shelterId
  async backfillShelterIds() {
    this.logger.log('Starting backfill of shelterId for attendance records...');

    // Get all devices and create a map of series -> shelterId
    // Handle both exact match and trimmed match for series
    const devices = await this.deviceModel.find({}).exec();
    const seriesToShelterMap = new Map<string, string>();
    devices.forEach(device => {
      if (device.series && device.shelterId) {
        const series = device.series.trim();
        seriesToShelterMap.set(series, device.shelterId.toString());
        // Also store original if different (for debugging)
        if (series !== device.series) {
          seriesToShelterMap.set(device.series, device.shelterId.toString());
        }
      }
    });

    this.logger.log(`Found ${seriesToShelterMap.size} devices with series mapped to shelters`);

    // Find all attendance records with series but no shelterId
    const recordsToUpdate = await this.attendanceModel.find({
      series: { $exists: true, $nin: [null, ''] },
      $or: [
        { shelterId: { $exists: false } },
        { shelterId: null },
      ],
    }).exec();

    this.logger.log(`Found ${recordsToUpdate.length} attendance records with series but no shelterId`);

    let updated = 0;
    let skipped = 0;
    const skippedSeries = new Set<string>();

    for (const record of recordsToUpdate) {
      if (record.series) {
        const series = record.series.trim();
        const shelterId = seriesToShelterMap.get(series);
        if (shelterId) {
          await this.attendanceModel.findByIdAndUpdate(record._id, {
            shelterId: shelterId,
          });
          updated++;
          this.logger.log(`Updated attendance record ${record.id}: series "${series}" -> shelterId "${shelterId}"`);
        } else {
          skippedSeries.add(series);
          this.logger.warn(`No device found for series "${series}" in attendance record ${record.id}`);
          skipped++;
        }
      }
    }

    const result = {
      message: 'Backfill completed',
      totalRecords: recordsToUpdate.length,
      updated,
      skipped,
      skippedSeries: Array.from(skippedSeries),
      availableDevices: Array.from(seriesToShelterMap.keys()),
    };

    this.logger.log(`Backfill completed: ${updated} updated, ${skipped} skipped`);
    if (skippedSeries.size > 0) {
      this.logger.warn(`Series not found in devices: ${Array.from(skippedSeries).join(', ')}`);
    }

    return result;
  }

  // Get attendance report with multiple filters
  async getAttendanceReport(filters: {
    page?: number;
    limit?: number;
    shelterId?: string;
    enrollId?: number;
    clientName?: string;
    machineType?: string;
    machineFor?: string;
    checkIn?: number; // 0 = arrival, 1 = departure
    series?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const page = filters.page || 1;
    const limit = filters.limit || 50;
    const skip = (page - 1) * limit;
    const query: any = {};

    // Filter by shelter and/or machineType
    if (filters.shelterId || filters.machineType) {
      // Get all devices matching the filters
      const deviceQuery: any = {};
      if (filters.shelterId) {
        deviceQuery.shelterId = filters.shelterId;
      }
      if (filters.machineType) {
        deviceQuery.machineType = filters.machineType;
      }
      if (filters.machineFor) {
        deviceQuery.machineFor = filters.machineFor;
      }

      const devices = await this.deviceModel.find(deviceQuery).exec();
      const deviceSeries = devices
        .map(d => d.series)
        .filter((s): s is string => !!s && s.trim() !== '');

      const deviceSeriesTrimmed = deviceSeries.map(s => s.trim());
      const allSeries = [...new Set([...deviceSeries, ...deviceSeriesTrimmed])];

      if (filters.shelterId) {
        // If machineFor or machineType filter is provided, only filter by series (strict filtering)
        // Otherwise, allow both shelterId and series matches
        if (filters.machineFor || filters.machineType) {
          // Strict filtering: only show attendance from devices matching the filters
          if (allSeries.length > 0) {
            query.series = { $in: allSeries };
          } else {
            query.series = { $in: [] }; // Empty array = no results
          }
        } else {
          // Normal filtering: show attendance by shelterId OR series
          const shelterObjectId = this.convertShelterIdToObjectId(filters.shelterId);
          if (allSeries.length > 0) {
            query.$or = [
              { shelterId: shelterObjectId },
              { series: { $in: allSeries } },
            ];
          } else {
            query.shelterId = shelterObjectId;
          }
        }
      } else if ((filters.machineType || filters.machineFor) && allSeries.length > 0) {
        // If only machineType or machineFor is provided (admin case), filter by series
        query.series = { $in: allSeries };
      } else if ((filters.machineType || filters.machineFor) && allSeries.length === 0) {
        // No devices match the machineType/machineFor filter, return empty result
        query._id = { $in: [] }; // This will return no results
      }
    }

    // Filter by enrollId
    if (filters.enrollId) {
      query.enrollId = filters.enrollId;
    }

    // Filter by client name (staffName)
    if (filters.clientName) {
      query.staffName = { $regex: filters.clientName, $options: 'i' }; // Case-insensitive search
    }

    // Filter by series - this should filter directly from attendance table
    // Series filter should be a direct AND condition, not part of $or
    if (filters.series) {
      query.series = filters.series.trim();
    }

    // Filter by arrival/departure (inout: 0 = arrival, 1 = departure)
    if (filters.checkIn !== undefined) {
      query.inout = filters.checkIn;
    }

    // Filter by date range
    if (filters.startDate && filters.endDate) {
      // Normalize dates to YYYY-MM-DD format (handles MM/DD/YYYY, DD/MM/YYYY, etc.)
      const normalizedStartDate = this.normalizeDate(filters.startDate);
      const normalizedEndDate = this.normalizeDate(filters.endDate);

      const startDateStr = normalizedStartDate.length === 10 ? `${normalizedStartDate} 00:00:00` : normalizedStartDate;
      const endDateStr = normalizedEndDate.length === 10 ? `${normalizedEndDate} 23:59:59` : normalizedEndDate;

      const dateFilter = {
        arriveTimeStr: {
          $gte: startDateStr,
          $lte: endDateStr,
        },
      };

      // If we have $or query (from shelter filter), combine with date and series filters using $and
      if (query.$or && query.$or.length > 0) {
        const orFilter = { $or: query.$or };
        const seriesFilter = query.series ? { series: query.series } : null;
        delete query.$or;
        // Remove series from query since we'll add it to $and explicitly
        if (query.series) {
          delete query.series;
        }
        const andConditions: any[] = [orFilter, dateFilter];
        // Explicitly add series filter if it exists
        if (seriesFilter) {
          andConditions.push(seriesFilter);
        }
        query.$and = andConditions;
      } else {
        // No $or query, just add date filter directly
        // Series filter is already in query.series, so it will be included automatically
        query.arriveTimeStr = dateFilter.arriveTimeStr;
      }
    }

    this.logger.log(`Attendance report query: ${JSON.stringify(query, null, 2)}`);

    const [rows, total] = await Promise.all([
      this.attendanceModel.find(query).sort({ arriveTimeStr: -1 }).skip(skip).limit(limit).exec(),
      this.attendanceModel.countDocuments(query).exec(),
    ]);

    // Get machine information for all records
    const seriesList = [...new Set(rows.map(r => r.series).filter((s): s is string => !!s && s.trim() !== ''))];
    const deviceQuery: any = { series: { $in: seriesList } };
    // If machineType filter is provided, also filter devices by machineType for enrichment
    if (filters.machineType) {
      deviceQuery.machineType = filters.machineType;
    }
    const devices = seriesList.length > 0
      ? await this.deviceModel.find(deviceQuery).exec()
      : [];

    const seriesToDeviceMap = new Map<string, any>();
    devices.forEach(device => {
      if (device.series) {
        const series = device.series.trim();
        seriesToDeviceMap.set(series, {
          machineName: device.name,
          machineType: device.machineType,
          machineFor: device.machineFor,
          location: device.location,
        });
        if (series !== device.series) {
          seriesToDeviceMap.set(device.series, {
            machineName: device.name,
            machineType: device.machineType,
            machineFor: device.machineFor,
            location: device.location,
          });
        }
      }
    });

    // Get all unique enrollIds from attendance records (filter out undefined/null/0)
    const enrollIds = [...new Set(rows.map(r => r.enrollId).filter((id): id is number => !!id && id !== 0))];

    // Fetch all rooms and find beds assigned to these enrollIds
    // Filter by shelterId if provided to only check beds in the same shelter
    const roomQuery: any = {};
    if (filters.shelterId) {
      roomQuery.shelterId = Types.ObjectId.isValid(filters.shelterId)
        ? new Types.ObjectId(filters.shelterId)
        : filters.shelterId;
    }
    const allRooms = await this.roomModel.find(roomQuery).exec();

    // Create a map of enrollId -> bed assignment info (normalize assignedUserId to number for matching)
    const enrollIdToBedMap = new Map<number, { roomNumber: string; bedNumber: string }>();
    allRooms.forEach(room => {
      room.beds.forEach(bed => {
        const eid = bed.assignedUserId != null ? Number(bed.assignedUserId) : NaN;
        if (!isNaN(eid) && enrollIds.includes(eid)) {
          enrollIdToBedMap.set(eid, {
            roomNumber: room.roomNumber,
            bedNumber: bed.bedNumber,
          });
        }
      });
    });

    // Add machine information and bed assignment to each record
    // Also filter by machineType if provided (to ensure device's machineType matches)
    const rowsWithMachineInfo = rows
      .map(record => {
        const recordObj: any = record.toObject();
        // Remove any machineType from attendance record - we only use device machineType
        delete recordObj.machineType;

        if (record.series) {
          const series = record.series.trim();
          const deviceInfo = seriesToDeviceMap.get(series) || seriesToDeviceMap.get(record.series);
          if (deviceInfo) {
            recordObj.machineName = deviceInfo.machineName;
            // Always use device machineType (arrival/departure) - ignore any machineType stored in attendance record
            recordObj.machineType = deviceInfo.machineType;
            recordObj.machineFor = deviceInfo.machineFor;
            recordObj.machineLocation = deviceInfo.location;
          }
        }

        // Add bed assignment information if enrollId exists and bed is assigned
        if (record.enrollId) {
          const bedInfo = enrollIdToBedMap.get(record.enrollId);
          if (bedInfo) {
            recordObj.assignedRoomNumber = bedInfo.roomNumber;
            recordObj.assignedBedNumber = bedInfo.bedNumber;
          }
        }

        return recordObj;
      })
      .filter(record => {
        // If machineType filter is provided, only include records where device's machineType matches
        if (filters.machineType) {
          // If record has no device info or machineType doesn't match, exclude it
          if (!record.machineType || record.machineType.toLowerCase() !== filters.machineType.toLowerCase()) {
            return false;
          }
        }
        return true;
      });

    // If machineType filter was applied after enrichment, we need to recalculate total
    // by counting all records that match the query and have the correct machineType
    let finalTotal = total;
    if (filters.machineType) {
      // Count how many records were filtered out on this page
      const filteredOutCount = rows.length - rowsWithMachineInfo.length;
      // This is an approximation - for exact count, we'd need to fetch all records
      // But since we're filtering by device series in the query, most should match
      // If we filtered out records, adjust total proportionally
      if (filteredOutCount > 0 && rows.length > 0) {
        // Estimate: if X% of this page was filtered, assume same % of total
        const filterRatio = rowsWithMachineInfo.length / rows.length;
        finalTotal = Math.ceil(total * filterRatio);
      }
    }

    return {
      total: finalTotal,
      page,
      limit,
      rows: rowsWithMachineInfo,
      filters: {
        enrollId: filters.enrollId,
        clientName: filters.clientName,
        machineType: filters.machineType,
        checkIn: filters.checkIn === 0 ? 'Arrival' : filters.checkIn === 1 ? 'Departure' : undefined,
        series: filters.series,
        startDate: filters.startDate,
        endDate: filters.endDate,
      },
    };
  }

  // Helper method to check device-series mapping for debugging
  async checkDeviceSeriesMapping(series: string, shelterId?: string) {
    const device = await this.deviceModel.findOne({ series }).exec();
    const attendanceWithSeries = await this.attendanceModel.find({ series }).limit(5).exec();

    return {
      series,
      deviceFound: !!device,
      deviceShelterId: device?.shelterId?.toString(),
      requestedShelterId: shelterId,
      matches: device?.shelterId?.toString() === shelterId,
      attendanceCount: await this.attendanceModel.countDocuments({ series }),
      sampleAttendance: attendanceWithSeries.map(a => ({
        id: a.id,
        staffName: a.staffName,
        series: a.series,
        shelterId: a.shelterId?.toString(),
      })),
    };
  }
}

