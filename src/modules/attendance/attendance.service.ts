import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Attendance, AttendanceDocument } from './entities/attendance.entity';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { BulkCreateAttendanceDto } from './dto/bulk-create-attendance.dto';
import { Device, DeviceDocument } from '../devices/entities/device.entity';
import { Room, RoomDocument } from '../rooms/entities/room.entity';

@Injectable()
export class AttendanceService {
  private readonly logger = new Logger(AttendanceService.name);

  constructor(
    @InjectModel(Attendance.name) private attendanceModel: Model<AttendanceDocument>,
    @InjectModel(Device.name) private deviceModel: Model<DeviceDocument>,
    @InjectModel(Room.name) private roomModel: Model<RoomDocument>,
  ) { }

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
    source?: string; // 'manual' or 'automatic'
  }) {
    const page = filters.page || 1;
    const limit = filters.limit || 10;
    const skip = (page - 1) * limit;
    const query: any = {};

    if (filters.shelterId) {
      // Build device query - filter by shelterId and optionally by machineType and machineFor
      const deviceQuery: any = { shelterId: filters.shelterId };
      if (filters.machineType) {
        deviceQuery.machineType = filters.machineType;
      }
      if (filters.machineFor) {
        deviceQuery.machineFor = filters.machineFor;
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
        // If machineFor or machineType filter is provided, only filter by series (strict filtering)
        // Otherwise, allow both shelterId and series matches
        if (filters.machineFor || filters.machineType) {
          // Strict filtering: only show attendance from devices matching the filters
          query.series = { $in: allSeries };
          this.logger.log(`Strict filtering: only attendance from devices with series in [${allSeries.join(', ')}]${machineTypeInfo}${machineForInfo}`);
        } else {
          // Normal filtering: show attendance by shelterId OR series
          query.$or = [
            { shelterId: filters.shelterId },
            { series: { $in: allSeries } },
          ];
          this.logger.log(`Filtering attendance by shelterId ${filters.shelterId} OR series in [${allSeries.join(', ')}]`);
        }
      } else {
        this.logger.warn(`No devices found for shelter ${filters.shelterId}${machineTypeInfo}${machineForInfo}`);
        // If machineFor or machineType filter is provided but no devices match, return empty result
        if (filters.machineFor || filters.machineType) {
          query.series = { $in: [] }; // Empty array = no results
        } else {
          // No devices for this shelter, only show records with matching shelterId
          query.shelterId = filters.shelterId;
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
    if (filters.source) {
      query.source = filters.source;
    }

    // Filter by bed number - find all beds with matching bedNumber and get their assigned enrollIds
    let bedNumberEnrollIds: number[] = [];
    if (filters.bedNumber) {
      const roomQuery: any = {};
      if (filters.shelterId) {
        roomQuery.shelterId = filters.shelterId;
      }

      // Find all rooms with beds matching the bed number
      const roomsWithBed = await this.roomModel.find(roomQuery).exec();
      const matchingEnrollIds = new Set<number>();

      roomsWithBed.forEach(room => {
        room.beds.forEach(bed => {
          if (bed.bedNumber === filters.bedNumber && bed.assignedUserId) {
            matchingEnrollIds.add(bed.assignedUserId);
          }
        });
      });

      bedNumberEnrollIds = Array.from(matchingEnrollIds);

      if (bedNumberEnrollIds.length > 0) {
        // If we already have an enrollId filter, combine them (both must match)
        if (query.enrollId) {
          // If the bedNumber filter's enrollIds don't include the specified enrollId, no results
          if (!bedNumberEnrollIds.includes(query.enrollId)) {
            // Return empty result by setting an impossible condition
            query.enrollId = -999999;
          }
        } else {
          // Filter by enrollIds from beds
          query.enrollId = { $in: bedNumberEnrollIds };
        }
        this.logger.log(`Filtering by bedNumber "${filters.bedNumber}" - found ${bedNumberEnrollIds.length} matching enrollIds: ${bedNumberEnrollIds.join(', ')}`);
      } else {
        // No beds found with this bedNumber, return empty result
        this.logger.log(`No beds found with bedNumber "${filters.bedNumber}"`);
        query.enrollId = -999999; // Impossible value to return no results
      }
    }

    // Add date range filter if provided - check arriveTimeStr between start and end dates
    if (filters.startDate && filters.endDate) {
      // Normalize dates to YYYY-MM-DD format (handles MM/DD/YYYY, DD/MM/YYYY, etc.)
      const normalizedStartDate = this.normalizeDate(filters.startDate);
      const normalizedEndDate = this.normalizeDate(filters.endDate);

      // Handle date comparison: attendance has format "2025-12-26 23:42:00"
      // User provides dates like "2025-12-28" or "10/12/2025" - normalize first, then compare
      // Convert to start of day and end of day for proper comparison
      const startDateStr = normalizedStartDate.length === 10 ? `${normalizedStartDate} 00:00:00` : normalizedStartDate;
      const endDateStr = normalizedEndDate.length === 10 ? `${normalizedEndDate} 23:59:59` : normalizedEndDate;

      const dateFilter = {
        arriveTimeStr: {
          $gte: startDateStr,
          $lte: endDateStr,
        },
      };

      // If we already have $or for series matching, combine with date filter using $and
      if (query.$or && query.$or.length > 0) {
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
        query.$and = andConditions;
      } else {
        // No $or query, just add date filter directly
        query.arriveTimeStr = dateFilter.arriveTimeStr;
      }
      this.logger.log(`Date filter: ${startDateStr} to ${endDateStr}`);
    }

    this.logger.log(`Final query: ${JSON.stringify(query, null, 2)}`);

    const [rows, total] = await Promise.all([
      this.attendanceModel.find(query).sort({ arriveTimeStr: -1 }).skip(skip).limit(limit).exec(),
      this.attendanceModel.countDocuments(query).exec(),
    ]);

    this.logger.log(`Found ${total} attendance records, returning ${rows.length} on page ${page}`);

    // Get all unique series from attendance records (filter out undefined/null/empty)
    const seriesList = [...new Set(rows.map(r => r.series).filter((s): s is string => !!s && s.trim() !== ''))];

    // Fetch all devices matching these series (only if we have series to look up)
    // Also filter by machineFor if provided to ensure device's machineFor matches
    const deviceQuery: any = { series: { $in: seriesList } };
    if (filters.machineFor) {
      deviceQuery.machineFor = filters.machineFor;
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
    const roomQuery: any = {};
    if (filters.shelterId) {
      roomQuery.shelterId = filters.shelterId;
    }
    const allRooms = await this.roomModel.find(roomQuery).exec();

    // Create a map of enrollId -> bed assignment info
    const enrollIdToBedMap = new Map<number, { roomNumber: string; bedNumber: string }>();
    allRooms.forEach(room => {
      room.beds.forEach(bed => {
        if (bed.assignedUserId && enrollIds.includes(bed.assignedUserId)) {
          enrollIdToBedMap.set(bed.assignedUserId, {
            roomNumber: room.roomNumber,
            bedNumber: bed.bedNumber,
          });
        }
      });
    });

    // Add machine information and bed assignment to each attendance record
    // Also filter by machineFor if provided (to ensure device's machineFor matches)
    const rowsWithMachineInfo = rows
      .map(record => {
        const recordObj: any = record.toObject();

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
            recordObj.assignedBedNumber = record.bedNumber;
          } else {
            // Automatic record - look up from bed assignments
            const bedInfo = enrollIdToBedMap.get(record.enrollId);
            if (bedInfo) {
              recordObj.assignedRoomNumber = bedInfo.roomNumber;
              recordObj.assignedBedNumber = bedInfo.bedNumber;
            }
          }
        }

        // Add source information (manual or automatic)
        recordObj.source = record.source || 'automatic';
        // Add clear indicator for manual entries
        recordObj.isManual = record.source === 'manual';
        recordObj.entryType = record.source === 'manual' ? 'Manual' : 'Automatic';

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

      if (deviceSeries.length > 0) {
        query.$or = [
          { shelterId: shelterId },
          { series: { $in: deviceSeries } },
        ];
      } else {
        query.shelterId = shelterId;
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

      if (deviceSeries.length > 0) {
        query.$or = [
          { shelterId: shelterId },
          { series: { $in: deviceSeries } },
        ];
      } else {
        query.shelterId = shelterId;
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

      if (deviceSeries.length > 0) {
        query.$or = [
          { shelterId: shelterId },
          { series: { $in: deviceSeries } },
        ];
      } else {
        query.shelterId = shelterId;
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

      if (deviceSeries.length > 0) {
        query.$or = [
          { shelterId: shelterId },
          { series: { $in: deviceSeries } },
        ];
      } else {
        query.shelterId = shelterId;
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
          if (allSeries.length > 0) {
            query.$or = [
              { shelterId: filters.shelterId },
              { series: { $in: allSeries } },
            ];
          } else {
            query.shelterId = filters.shelterId;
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
      roomQuery.shelterId = filters.shelterId;
    }
    const allRooms = await this.roomModel.find(roomQuery).exec();

    // Create a map of enrollId -> bed assignment info
    const enrollIdToBedMap = new Map<number, { roomNumber: string; bedNumber: string }>();
    allRooms.forEach(room => {
      room.beds.forEach(bed => {
        if (bed.assignedUserId && enrollIds.includes(bed.assignedUserId)) {
          enrollIdToBedMap.set(bed.assignedUserId, {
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

