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

  // Get all attendance records with pagination (filtered by shelterId and machineType if provided)
  // NOTE: shelterId comes from the authenticated user's token
  // Filtering logic:
  // 1. If attendance has shelterId set -> filter by shelterId
  // 2. If attendance has series -> check if series belongs to a device owned by this shelter
  // 3. If machineType provided -> filter by devices with that machineType
  // This ensures attendance is shown even if shelterId wasn't set during creation
  async findAll(page: number = 1, limit: number = 10, shelterId?: string, startDate?: string, endDate?: string, machineType?: string) {
    const skip = (page - 1) * limit;
    const query: any = {};

    if (shelterId) {
      // Build device query - filter by shelterId and optionally by machineType
      const deviceQuery: any = { shelterId };
      if (machineType) {
        deviceQuery.machineType = machineType;
      }

      // Get all devices belonging to this shelter (and matching machineType if provided)
      const devices = await this.deviceModel.find(deviceQuery).exec();
      // Get all series numbers - include both original and trimmed versions for matching
      const deviceSeries = devices
        .map(d => d.series)
        .filter(s => s && s !== '');

      // Also create trimmed versions for matching
      const deviceSeriesTrimmed = deviceSeries.map(s => s.trim());
      // Combine both to handle any whitespace issues
      const allSeries = [...new Set([...deviceSeries, ...deviceSeriesTrimmed])];

      const machineTypeInfo = machineType ? ` with machineType "${machineType}"` : '';
      this.logger.log(`Shelter ${shelterId} has ${devices.length} devices${machineTypeInfo} with series: ${deviceSeries.join(', ')}`);

      if (allSeries.length > 0) {
        // Filter attendance by:
        // 1. shelterId matches (if set on attendance record)
        // 2. OR series matches any device belonging to this shelter (and machineType if specified)
        // Use $in with both original and trimmed series values
        query.$or = [
          { shelterId: shelterId },
          { series: { $in: allSeries } },
        ];
        this.logger.log(`Filtering attendance by shelterId ${shelterId} OR series in [${allSeries.join(', ')}]${machineTypeInfo}`);
      } else {
        this.logger.warn(`No devices found for shelter ${shelterId}${machineTypeInfo}`);
        // No devices for this shelter, only show records with matching shelterId
        query.shelterId = shelterId;
      }
    }

    // Add date range filter if provided
    if (startDate && endDate) {
      // Handle date comparison: attendance has format "2025-12-26 23:42:00"
      // User provides dates like "2025-12-28" - we need to compare date part only
      // Convert to start of day and end of day for proper comparison
      const startDateStr = startDate.length === 10 ? `${startDate} 00:00:00` : startDate;
      const endDateStr = endDate.length === 10 ? `${endDate} 23:59:59` : endDate;

      const dateFilter = {
        arriveTimeStr: {
          $gte: startDateStr,
          $lte: endDateStr,
        },
      };

      // If we already have $or for series matching, combine with date filter using $and
      if (query.$or && query.$or.length > 0) {
        const seriesFilter = { $or: query.$or };
        delete query.$or;
        query.$and = [seriesFilter, dateFilter];
      } else {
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
    const devices = seriesList.length > 0
      ? await this.deviceModel.find({
        series: { $in: seriesList }
      }).exec()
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
    if (shelterId) {
      roomQuery.shelterId = shelterId;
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
    const rowsWithMachineInfo = rows.map(record => {
      const recordObj: any = record.toObject();

      // Remove any machineType from attendance record - we only use device machineType
      delete recordObj.machineType;

      // Get machine info from device lookup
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

      // machineType is already included from device lookup above
      // It will be "arrival" or "departure" as set in the device

      return recordObj;
    });

    return {
      total,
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
    checkIn?: number; // 0 = arrival, 1 = departure
    series?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const page = filters.page || 1;
    const limit = filters.limit || 50;
    const skip = (page - 1) * limit;
    const query: any = {};

    // Filter by shelter
    if (filters.shelterId) {
      // Get all devices belonging to this shelter
      const deviceQuery: any = { shelterId: filters.shelterId };
      if (filters.machineType) {
        deviceQuery.machineType = filters.machineType;
      }

      const devices = await this.deviceModel.find(deviceQuery).exec();
      const deviceSeries = devices
        .map(d => d.series)
        .filter((s): s is string => !!s && s.trim() !== '');

      const deviceSeriesTrimmed = deviceSeries.map(s => s.trim());
      const allSeries = [...new Set([...deviceSeries, ...deviceSeriesTrimmed])];

      if (allSeries.length > 0) {
        query.$or = [
          { shelterId: filters.shelterId },
          { series: { $in: allSeries } },
        ];
      } else {
        query.shelterId = filters.shelterId;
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
      const startDateStr = filters.startDate.length === 10 ? `${filters.startDate} 00:00:00` : filters.startDate;
      const endDateStr = filters.endDate.length === 10 ? `${filters.endDate} 23:59:59` : filters.endDate;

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
    const devices = seriesList.length > 0
      ? await this.deviceModel.find({ series: { $in: seriesList } }).exec()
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
    const rowsWithMachineInfo = rows.map(record => {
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
    });

    return {
      total,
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

