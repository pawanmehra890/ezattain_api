import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Attendance } from './entities/attendance.entity';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { BulkCreateAttendanceDto } from './dto/bulk-create-attendance.dto';
import { Device } from '../devices/entities/device.entity';
import { Room } from '../rooms/entities/room.entity';
import { Shelter } from '../shelters/entities/shelter.entity';
import { Employee } from '../employees/entities/employee.entity';
import { ClientPass } from '../passes/entities/client-pass.entity';

@Injectable()
export class AttendanceService {
  private readonly logger = new Logger(AttendanceService.name);

  constructor(
    @InjectRepository(Attendance) private attendanceRepo: Repository<Attendance>,
    @InjectRepository(Device) private deviceRepo: Repository<Device>,
    @InjectRepository(Room) private roomRepo: Repository<Room>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(Employee) private employeeRepo: Repository<Employee>,
    @InjectRepository(ClientPass) private clientPassRepo: Repository<ClientPass>,
  ) { }

  private convertBedNumberToLetter(bedNumber: string): string {
    if (!bedNumber) return bedNumber;
    const match = bedNumber.match(/^(.+)-(\d+)$/);
    if (match) {
      const numericSuffix = parseInt(match[2], 10);
      if (numericSuffix >= 1 && numericSuffix <= 26) return `${match[1]}-${String.fromCharCode(64 + numericSuffix)}`;
    }
    return bedNumber;
  }

  private normalizeDate(dateStr: string): string {
    if (!dateStr) return dateStr;
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
    if (dateStr.includes('/')) {
      const parts = dateStr.split('/');
      if (parts.length === 3) {
        const [p1, p2, year] = [parseInt(parts[0]), parseInt(parts[1]), parseInt(parts[2])];
        if (p1 > 12) return `${year}-${String(p2).padStart(2, '0')}-${String(p1).padStart(2, '0')}`;
        return `${year}-${String(p1).padStart(2, '0')}-${String(p2).padStart(2, '0')}`;
      }
    }
    const date = new Date(dateStr);
    if (!isNaN(date.getTime())) return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return dateStr;
  }

  private getPassFlagForAttendance(recordObj: any, record: any, passes: any[], shelterIdStr: string): 'onTime' | 'early' | 'late' | null {
    let attDate: Date;
    if (recordObj.arriveTime && typeof recordObj.arriveTime === 'number') attDate = new Date(recordObj.arriveTime);
    else if (recordObj.arriveTimeStr) {
      const m = recordObj.arriveTimeStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
      if (!m) return null;
      attDate = new Date(parseInt(m[1]), parseInt(m[2]) - 1, parseInt(m[3]), parseInt(m[4]), parseInt(m[5]), parseInt(m[6]));
    } else return null;

    const attDateStr = `${attDate.getFullYear()}-${String(attDate.getMonth() + 1).padStart(2, '0')}-${String(attDate.getDate()).padStart(2, '0')}`;
    const attTimeMinutes = attDate.getHours() * 60 + attDate.getMinutes();

    for (const pass of passes) {
      const passShelterStr = pass.shelterId?.toString?.() || pass.shelterId;
      if (passShelterStr !== shelterIdStr) continue;
      const passStartStr = pass.startDate.toISOString().substring(0, 10);
      const passEndStr = pass.endDate.toISOString().substring(0, 10);
      if (attDateStr < passStartStr || attDateStr > passEndStr) continue;
      const enrollMatch = pass.enrollId != null && record.enrollId != null && Number(pass.enrollId) === Number(record.enrollId);
      const clientName = pass.clientId?.fullName?.trim?.()?.toLowerCase?.();
      const staffName = record.staffName?.trim?.()?.toLowerCase?.();
      const nameMatch = !!clientName && !!staffName && clientName === staffName;
      if (!enrollMatch && !nameMatch) continue;
      const [startH, startM] = (pass.startTime || '00:00').split(':').map(Number);
      const [endH, endM] = (pass.endTime || '23:59').split(':').map(Number);
      const startMinutes = startH * 60 + startM, endMinutes = endH * 60 + endM;
      if (attTimeMinutes < startMinutes) return 'early';
      if (attTimeMinutes > endMinutes) return 'late';
      return 'onTime';
    }
    return null;
  }

  async create(createAttendanceDto: CreateAttendanceDto): Promise<Attendance> {
    if (createAttendanceDto.series && !createAttendanceDto.shelterId) {
      const device = await this.deviceRepo.findOne({ where: { series: createAttendanceDto.series.trim() } });
      if (device?.shelterId) createAttendanceDto.shelterId = device.shelterId;
    }
    const existing = createAttendanceDto.id != null
      ? await this.attendanceRepo.findOne({ where: { attendanceId: Number(createAttendanceDto.id) } })
      : null;
    if (existing) { Object.assign(existing, createAttendanceDto); return this.attendanceRepo.save(existing); }
    return this.attendanceRepo.save(this.attendanceRepo.create(createAttendanceDto as any)) as unknown as Promise<Attendance>;
  }

  async bulkCreate(
    bulkCreateDto: BulkCreateAttendanceDto,
    // Accept pre-built maps from cron service to avoid redundant DB fetch per page
    prebuiltMaps?: {
      seriesToShelter: Map<string, string>;
      seriesToMachine: Map<string, string>;
    },
  ) {
    // Only hit the DB if the caller didn't pass pre-built maps
    let seriesToShelter: Map<string, string>;
    let seriesToMachine: Map<string, string>;
    if (prebuiltMaps) {
      seriesToShelter = prebuiltMaps.seriesToShelter;
      seriesToMachine = prebuiltMaps.seriesToMachine;
    } else {
      const devices = await this.deviceRepo.find();
      seriesToShelter = new Map(devices.filter(d => d.series && d.shelterId).map(d => [d.series, d.shelterId as string]));
      seriesToMachine = new Map(devices.filter(d => d.series && d.machineType).map(d => [d.series, d.machineType as string]));
    }

    const results = { created: 0, updated: 0, errors: [] as string[] };
    if (!bulkCreateDto.rows.length) return { message: 'No records to process', results };

    // Resolve shelterId from series map for rows missing it
    const rows = bulkCreateDto.rows.map(data => {
      if (data.series && !data.shelterId) {
        const s = seriesToShelter.get(data.series.trim());
        if (s) data.shelterId = s;
      }
      return data;
    });

    // Split rows into those with a known attendanceId (update candidates) and new ones
    const withId = rows.filter(r => r.id != null);
    const withoutId = rows.filter(r => r.id == null);

    // Bulk upsert rows that have an id using TypeORM upsert (single SQL statement)
    if (withId.length > 0) {
      try {
        await this.attendanceRepo
          .createQueryBuilder()
          .insert()
          .into('attendance')
          .values(withId.map(r => ({ ...r, attendanceId: Number(r.id) })) as any[])
          .orUpdate(
            // columns to update on conflict
            ['staffId', 'staffNumber', 'enrollId', 'staffName', 'type', 'arriveTime',
             'arriveTimeStr', 'series', 'mode', 'inout', 'event', 'shelterId',
             'temperature', 'deptId', 'deptName'],
            // conflict target
            ['attendanceId'],
          )
          .execute();
        results.updated += withId.length;
      } catch (error) {
        results.errors.push(`Bulk upsert error: ${error.message}`);
      }
    }

    // Insert genuinely new rows (no id) individually — rare case
    for (const data of withoutId) {
      try {
        await this.attendanceRepo.save(this.attendanceRepo.create(data as any));
        results.created++;
      } catch (error) {
        results.errors.push(`Error inserting record: ${error.message}`);
      }
    }

    return { message: 'Attendance records processed successfully', results };
  }

  async findAll(filters: {
    page?: number; limit?: number; shelterId?: string; startDate?: string; endDate?: string;
    machineType?: string; machineFor?: string; enrollId?: number; clientName?: string;
    checkIn?: number; series?: string; bedNumber?: string; roomId?: string;
    source?: string; atten?: boolean; meals?: boolean; remark?: string; roomNumber?: string;
  }) {
    const page = filters.page || 1, limit = filters.limit || 10;
    const qb = this.attendanceRepo.createQueryBuilder('a');

    // Shelter + source filtering
    if (filters.shelterId) {
      if (filters.source === 'manual') {
        qb.andWhere('a.shelterId = :shelterId', { shelterId: filters.shelterId });
      } else {
        // Get device series for this shelter
        const deviceQb = this.deviceRepo.createQueryBuilder('d').select('d.series').where('d.shelterId = :shelterId', { shelterId: filters.shelterId });
        if (filters.machineType) deviceQb.andWhere('d.machineType = :machineType', { machineType: filters.machineType });
        if (filters.machineFor) deviceQb.andWhere('d.machineFor ILIKE :machineFor', { machineFor: filters.machineFor });
        const devices = await deviceQb.getMany();
        const seriesList = devices.map(d => d.series).filter(Boolean);

        if (seriesList.length > 0) {
          qb.andWhere('(a.shelterId = :shelterId OR a.series IN (:...seriesList))', { shelterId: filters.shelterId, seriesList });
        } else {
          qb.andWhere('a.shelterId = :shelterId', { shelterId: filters.shelterId });
        }
      }
    }

    if (filters.source) qb.andWhere('a.source = :source', { source: filters.source });
    if (filters.enrollId) qb.andWhere('a.enrollId = :enrollId', { enrollId: filters.enrollId });
    if (filters.clientName) qb.andWhere('a.staffName ILIKE :clientName', { clientName: `%${filters.clientName}%` });
    if (filters.series) qb.andWhere('a.series = :series', { series: filters.series.trim() });
    if (filters.checkIn !== undefined) qb.andWhere('a.inout = :inout', { inout: filters.checkIn });
    if (filters.roomNumber) qb.andWhere('a.roomNumber ILIKE :roomNumber', { roomNumber: `%${filters.roomNumber}%` });

    // Remark/meal filtering
    const normalizedRemark = filters.remark?.trim();
    const validRemarks = ['breakfast', 'lunch', 'dinner', 'curfew'];
    if (normalizedRemark && validRemarks.includes(normalizedRemark.toLowerCase())) {
      qb.andWhere('a.remark ILIKE :remark', { remark: `%${normalizedRemark}%` });
    } else if (filters.meals) {
      qb.andWhere("a.remark ~* 'breakfast|lunch|dinner'");
    } else if (filters.atten) {
      qb.andWhere("(a.remark IS NULL OR a.remark = '' OR a.remark !~* 'breakfast|lunch|dinner')");
    }

    // Bed number filtering
    if (filters.bedNumber) {
      const nb = filters.bedNumber.trim();
      const roomQb = this.roomRepo.createQueryBuilder('r');
      if (filters.shelterId) roomQb.andWhere('r.shelterId = :shelterId', { shelterId: filters.shelterId });
      if (filters.roomId) roomQb.andWhere('r.id = :roomId', { roomId: filters.roomId });
      const rooms = await roomQb.getMany();
      const enrollIds: number[] = [];
      rooms.forEach(r => (r.beds || []).forEach((b: any) => {
        if (b.bedNumber?.trim().toLowerCase() === nb.toLowerCase() && b.assignedUserId != null) enrollIds.push(Number(b.assignedUserId));
      }));
      if (enrollIds.length > 0) qb.andWhere('(a.enrollId IN (:...enrollIds) OR (a.source = :manual AND a.bedNumber ILIKE :bn))', { enrollIds, manual: 'manual', bn: nb });
      else qb.andWhere('a.source = :manual AND a.bedNumber ILIKE :bn', { manual: 'manual', bn: nb });
    }

    // Date range filtering
    if (filters.startDate && filters.endDate) {
      const s = this.normalizeDate(filters.startDate), e = this.normalizeDate(filters.endDate);
      qb.andWhere('a.arriveTimeStr >= :start AND a.arriveTimeStr <= :end', { start: `${s} 00:00:00`, end: `${e} 23:59:59` });
    }

    qb.orderBy('a.arriveTime', 'DESC').addOrderBy('a.arriveTimeStr', 'DESC').skip((page - 1) * limit).take(limit);
    const [rows, total] = await qb.getManyAndCount();

    // Enrich with device info, bed assignments, shelter names
    const seriesList = [...new Set(rows.map(r => r.series).filter(Boolean))];
    const deviceMap = new Map<string, any>();
    if (seriesList.length > 0) {
      const deviceQb = this.deviceRepo.createQueryBuilder('d').where('d.series IN (:...seriesList)', { seriesList });
      if (filters.machineFor) deviceQb.andWhere('d.machineFor ILIKE :machineFor', { machineFor: filters.machineFor });
      const devices = await deviceQb.getMany();
      devices.forEach(d => { if (d.series) deviceMap.set(d.series.trim(), { machineName: d.name, machineType: d.machineType, machineFor: d.machineFor, location: d.location }); });
    }

    const enrollIds = [...new Set(rows.map(r => r.enrollId).filter(Boolean))];
    const enrollIdToBed = new Map<number, any>();
    if (enrollIds.length > 0) {
      const roomQb = this.roomRepo.createQueryBuilder('r');
      if (filters.shelterId) roomQb.andWhere('r.shelterId = :shelterId', { shelterId: filters.shelterId });
      if (filters.roomId) roomQb.andWhere('r.id = :roomId', { roomId: filters.roomId });
      const rooms = await roomQb.getMany();
      rooms.forEach(r => (r.beds || []).forEach((b: any) => {
        const eid = b.assignedUserId != null ? Number(b.assignedUserId) : NaN;
        if (!isNaN(eid) && enrollIds.includes(eid)) enrollIdToBed.set(eid, { roomNumber: r.roomNumber, bedNumber: b.bedNumber, roomId: r.id, floor: r.floor });
      }));
    }

    const shelterIds = [...new Set(rows.map(r => r.shelterId).filter(Boolean))];
    const shelterMap = new Map<string, string>();
    if (shelterIds.length > 0) {
      const shelters = await this.shelterRepo.createQueryBuilder('s').select(['s.id', 's.name']).where('s.id IN (:...shelterIds)', { shelterIds }).getMany();
      shelters.forEach(s => shelterMap.set(s.id, s.name));
    }

    // Passes for flag
    let passesForFlag: any[] = [];
    if (shelterIds.length > 0 && rows.length > 0) {
      passesForFlag = await this.clientPassRepo.createQueryBuilder('p').where('p.shelterId IN (:...shelterIds)', { shelterIds }).leftJoinAndSelect('p.clientId', 'client').getMany();
    }

    const enriched = rows.map(record => {
      const obj: any = { ...record };
      // Parse arriveTime from arriveTimeStr if missing
      if (obj.arriveTimeStr && !obj.arriveTime) {
        const parts = obj.arriveTimeStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/);
        if (parts) {
          const istOffsetMs = 5.5 * 60 * 60 * 1000;
          obj.arriveTime = new Date(Date.UTC(parseInt(parts[1]), parseInt(parts[2]) - 1, parseInt(parts[3]), parseInt(parts[4]), parseInt(parts[5]), parseInt(parts[6]))).getTime() - istOffsetMs;
        }
      }
      delete obj.machineType;
      if (record.series) {
        const di = deviceMap.get(record.series.trim());
        if (di) { obj.machineName = di.machineName; obj.machineType = di.machineType; obj.machineFor = di.machineFor; obj.machineLocation = di.location; }
      } else if (record.source === 'manual') {
        obj.machineName = 'Manual Entry'; obj.machineType = record.inout === 0 ? 'arrival' : 'departure'; obj.machineFor = null; obj.machineLocation = null;
      }
      if (record.enrollId) {
        if (record.source === 'manual' && record.roomNumber && record.bedNumber) {
          obj.assignedRoomNumber = record.roomNumber;
          obj.assignedBedNumber = this.convertBedNumberToLetter(record.bedNumber);
        } else {
          const bi = enrollIdToBed.get(record.enrollId);
          if (bi) { obj.assignedRoomNumber = bi.roomNumber; obj.assignedBedNumber = this.convertBedNumberToLetter(bi.bedNumber); obj.roomId = bi.roomId; obj.floor = bi.floor; }
        }
      }
      obj.source = record.source || 'automatic';
      obj.isManual = record.source === 'manual';
      obj.entryType = record.source === 'manual' ? 'Manual' : 'Automatic';
      const shelterName = record.shelterId ? (shelterMap.get(record.shelterId) || null) : null;
      obj.shelterName = shelterName;
      if (record.source === 'manual') obj.createdBy = shelterName ? `${shelterName} (shelter)` : record.createdByName || 'Unknown';
      obj.passFlag = this.getPassFlagForAttendance(obj, record, passesForFlag, record.shelterId || '');
      return obj;
    }).filter(obj => {
      if (filters.machineFor && obj.source !== 'manual') { if (!obj.machineFor || obj.machineFor.toLowerCase() !== filters.machineFor.toLowerCase()) return false; }
      if (filters.machineType) {
        if (obj.source === 'manual') { if (filters.machineType === 'arrival' && obj.inout !== 0) return false; if (filters.machineType === 'departure' && obj.inout !== 1) return false; }
        else { if (!obj.machineType || obj.machineType.toLowerCase() !== filters.machineType.toLowerCase()) return false; }
      }
      return true;
    });

    return { total, rows: enriched, timezone: { filter: 'UTC', note: 'Date filtering uses UTC timestamps.' } };
  }

  async findByStaffId(staffId: number, shelterId?: string) {
    const qb = this.attendanceRepo.createQueryBuilder('a').where('a.staffId = :staffId', { staffId }).orderBy('a.arriveTimeStr', 'DESC');
    if (shelterId) {
      const seriesList = (await this.deviceRepo.find({ where: { shelterId } })).map(d => d.series).filter(Boolean);
      if (seriesList.length > 0) qb.andWhere('(a.shelterId = :shelterId OR a.series IN (:...seriesList))', { shelterId, seriesList });
      else qb.andWhere('a.shelterId = :shelterId', { shelterId });
    }
    return qb.getMany();
  }

  async findByStaffNumber(staffNumber: string, shelterId?: string) {
    const qb = this.attendanceRepo.createQueryBuilder('a').where('a.staffNumber = :staffNumber', { staffNumber }).orderBy('a.arriveTimeStr', 'DESC');
    if (shelterId) {
      const seriesList = (await this.deviceRepo.find({ where: { shelterId } })).map(d => d.series).filter(Boolean);
      if (seriesList.length > 0) qb.andWhere('(a.shelterId = :shelterId OR a.series IN (:...seriesList))', { shelterId, seriesList });
      else qb.andWhere('a.shelterId = :shelterId', { shelterId });
    }
    return qb.getMany();
  }

  async findByDateRange(startDate: string, endDate: string, shelterId?: string) {
    const qb = this.attendanceRepo.createQueryBuilder('a')
      .where('a.arriveTimeStr >= :start AND a.arriveTimeStr <= :end', { start: startDate, end: endDate })
      .orderBy('a.arriveTimeStr', 'DESC');
    if (shelterId) {
      const seriesList = (await this.deviceRepo.find({ where: { shelterId } })).map(d => d.series).filter(Boolean);
      if (seriesList.length > 0) qb.andWhere('(a.shelterId = :shelterId OR a.series IN (:...seriesList))', { shelterId, seriesList });
      else qb.andWhere('a.shelterId = :shelterId', { shelterId });
    }
    return qb.getMany();
  }

  async findByCustomerId(customerId: number, shelterId?: string) {
    const qb = this.attendanceRepo.createQueryBuilder('a').where('a.customerId = :customerId', { customerId }).orderBy('a.arriveTimeStr', 'DESC');
    if (shelterId) {
      const seriesList = (await this.deviceRepo.find({ where: { shelterId } })).map(d => d.series).filter(Boolean);
      if (seriesList.length > 0) qb.andWhere('(a.shelterId = :shelterId OR a.series IN (:...seriesList))', { shelterId, seriesList });
      else qb.andWhere('a.shelterId = :shelterId', { shelterId });
    }
    return qb.getMany();
  }

  async backfillShelterIds() {
    const devices = await this.deviceRepo.find();
    const seriesToShelter = new Map(devices.filter(d => d.series && d.shelterId).map(d => [d.series.trim(), d.shelterId]));
    const records = await this.attendanceRepo.createQueryBuilder('a').where('a.series IS NOT NULL AND a.series != :empty', { empty: '' }).andWhere('(a.shelterId IS NULL)').getMany();
    let updated = 0, skipped = 0;
    const skippedSeries = new Set<string>();
    for (const record of records) {
      const shelterId = seriesToShelter.get(record.series?.trim() ?? '');
      if (shelterId) { record.shelterId = shelterId; await this.attendanceRepo.save(record); updated++; }
      else { skippedSeries.add(record.series || ''); skipped++; }
    }
    return { message: 'Backfill completed', totalRecords: records.length, updated, skipped, skippedSeries: Array.from(skippedSeries) };
  }

  async getAttendanceReport(filters: { page?: number; limit?: number; shelterId?: string; enrollId?: number; clientName?: string; machineType?: string; machineFor?: string; checkIn?: number; series?: string; startDate?: string; endDate?: string }) {
    const page = filters.page || 1, limit = filters.limit || 50;
    const qb = this.attendanceRepo.createQueryBuilder('a');

    if (filters.shelterId) {
      const deviceQb = this.deviceRepo.createQueryBuilder('d').select('d.series').where('d.shelterId = :shelterId', { shelterId: filters.shelterId });
      if (filters.machineType) deviceQb.andWhere('d.machineType = :machineType', { machineType: filters.machineType });
      if (filters.machineFor) deviceQb.andWhere('d.machineFor = :machineFor', { machineFor: filters.machineFor });
      const devices = await deviceQb.getMany();
      const seriesList = devices.map(d => d.series).filter(Boolean);
      if (seriesList.length > 0 && (filters.machineFor || filters.machineType)) qb.andWhere('a.series IN (:...seriesList)', { seriesList });
      else if (seriesList.length > 0) qb.andWhere('(a.shelterId = :shelterId OR a.series IN (:...seriesList))', { shelterId: filters.shelterId, seriesList });
      else qb.andWhere('a.shelterId = :shelterId', { shelterId: filters.shelterId });
    }

    if (filters.enrollId) qb.andWhere('a.enrollId = :enrollId', { enrollId: filters.enrollId });
    if (filters.clientName) qb.andWhere('a.staffName ILIKE :cn', { cn: `%${filters.clientName}%` });
    if (filters.series) qb.andWhere('a.series = :series', { series: filters.series.trim() });
    if (filters.checkIn !== undefined) qb.andWhere('a.inout = :inout', { inout: filters.checkIn });
    if (filters.startDate && filters.endDate) {
      const s = this.normalizeDate(filters.startDate), e = this.normalizeDate(filters.endDate);
      qb.andWhere('a.arriveTimeStr >= :start AND a.arriveTimeStr <= :end', { start: `${s} 00:00:00`, end: `${e} 23:59:59` });
    }

    qb.orderBy('a.arriveTimeStr', 'DESC').skip((page - 1) * limit).take(limit);
    const [rows, total] = await qb.getManyAndCount();

    // Enrich with device info + bed assignments
    const seriesList = [...new Set(rows.map(r => r.series).filter(Boolean))];
    const deviceMap = new Map<string, any>();
    if (seriesList.length > 0) {
      (await this.deviceRepo.createQueryBuilder('d').where('d.series IN (:...seriesList)', { seriesList }).getMany())
        .forEach(d => { if (d.series) deviceMap.set(d.series.trim(), { machineName: d.name, machineType: d.machineType, machineFor: d.machineFor, location: d.location }); });
    }
    const enrollIds = [...new Set(rows.map(r => r.enrollId).filter(Boolean))];
    const enrollIdToBed = new Map<number, any>();
    if (enrollIds.length > 0) {
      const roomQb = this.roomRepo.createQueryBuilder('r');
      if (filters.shelterId) roomQb.andWhere('r.shelterId = :shelterId', { shelterId: filters.shelterId });
      (await roomQb.getMany()).forEach(r => (r.beds || []).forEach((b: any) => {
        const eid = b.assignedUserId != null ? Number(b.assignedUserId) : NaN;
        if (!isNaN(eid) && enrollIds.includes(eid)) enrollIdToBed.set(eid, { roomNumber: r.roomNumber, bedNumber: b.bedNumber });
      }));
    }

    const enriched = rows.map(record => {
      const obj: any = { ...record };
      delete obj.machineType;
      if (record.series) { const di = deviceMap.get(record.series.trim()); if (di) { obj.machineName = di.machineName; obj.machineType = di.machineType; obj.machineFor = di.machineFor; obj.machineLocation = di.location; } }
      if (record.enrollId) { const bi = enrollIdToBed.get(record.enrollId); if (bi) { obj.assignedRoomNumber = bi.roomNumber; obj.assignedBedNumber = bi.bedNumber; } }
      return obj;
    }).filter(obj => {
      if (filters.machineType && (!obj.machineType || obj.machineType.toLowerCase() !== filters.machineType.toLowerCase())) return false;
      return true;
    });

    return { total, page, limit, rows: enriched, filters: { enrollId: filters.enrollId, clientName: filters.clientName, machineType: filters.machineType, series: filters.series, startDate: filters.startDate, endDate: filters.endDate } };
  }

  async checkDeviceSeriesMapping(series: string, shelterId?: string) {
    const device = await this.deviceRepo.findOne({ where: { series } });
    const sample = await this.attendanceRepo.find({ where: { series }, take: 5 });
    return { series, deviceFound: !!device, deviceShelterId: device?.shelterId, requestedShelterId: shelterId, matches: device?.shelterId === shelterId, attendanceCount: await this.attendanceRepo.count({ where: { series } }), sampleAttendance: sample.map(a => ({ id: a.id, staffName: a.staffName, series: a.series, shelterId: a.shelterId })) };
  }
}
