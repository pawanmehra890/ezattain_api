import { Injectable, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ClientPass, ClientPassDocument } from './entities/client-pass.entity';
import { Client, ClientDocument } from '../clients/entities/client.entity';
import { Attendance, AttendanceDocument } from '../attendance/entities/attendance.entity';
import { CreateClientPassDto } from './dto/create-client-pass.dto';

/** Pass is expired when current date/time is past endDate + endTime (e.g. pass 10–12 expires after 12). */
function isPassExpired(endDate: Date, endTime: string): boolean {
  const d = new Date(endDate);
  const [h, m] = endTime.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return Date.now() > d.getTime();
}

function addIsExpiredToPass(pass: any): any {
  return {
    ...pass,
    isExpired: isPassExpired(pass.endDate, pass.endTime),
  };
}

/** Per-day attendance vs pass window: onTime if attendance in window, else late. */
export interface PassAttendanceDay {
  date: string; // YYYY-MM-DD
  status: 'onTime' | 'late';
}

export interface PassAttendanceStatus {
  perDay: PassAttendanceDay[];
  onTimeCount: number;
  lateCount: number;
  attendanceStatus: 'onTime' | 'late' | 'partial'; // onTime = all days on time, late = all late, partial = mix
}

@Injectable()
export class PassesService {
  constructor(
    @InjectModel(ClientPass.name) private clientPassModel: Model<ClientPassDocument>,
    @InjectModel(Client.name) private clientModel: Model<ClientDocument>,
    @InjectModel(Attendance.name) private attendanceModel: Model<AttendanceDocument>,
  ) { }

  private toObjectId(value: string, fieldName: string): Types.ObjectId {
    if (!value || typeof value !== 'string') {
      throw new BadRequestException(`Invalid ${fieldName}`);
    }
    if (!Types.ObjectId.isValid(value)) {
      throw new BadRequestException(`Invalid ${fieldName}: not a valid ID`);
    }
    return new Types.ObjectId(value);
  }

  /**
   * Check attendance against pass window for each day. If client marked attendance within
   * pass time (e.g. 9–10) on that day → onTime; else → late.
   * Match by enrollId (preferred) or by client fullName (staffName).
   */
  private async getAttendanceStatusForPass(
    pass: { startDate: Date; endDate: Date; startTime: string; endTime: string; enrollId?: number },
    clientFullName: string | null | undefined,
    facilityIdObj: Types.ObjectId,
  ): Promise<PassAttendanceStatus | null> {
    const hasEnrollId = pass.enrollId != null && !isNaN(Number(pass.enrollId));
    const hasName = clientFullName && typeof clientFullName === 'string' && clientFullName.trim().length > 0;
    if (!hasEnrollId && !hasName) return null;

    const start = new Date(pass.startDate);
    const end = new Date(pass.endDate);
    const [startH, startM] = pass.startTime.split(':').map(Number);
    const [endH, endM] = pass.endTime.split(':').map(Number);

    const perDay: PassAttendanceDay[] = [];
    const facilityMatch = { $in: [facilityIdObj, facilityIdObj.toString()] };

    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const windowStart = new Date(d);
      windowStart.setHours(startH, startM, 0, 0);
      const windowEnd = new Date(d);
      windowEnd.setHours(endH, endM, 0, 0);
      const windowStartMs = windowStart.getTime();
      const windowEndMs = windowEnd.getTime();

      const timeCondition = [
        { arriveTime: { $gte: windowStartMs, $lte: windowEndMs } },
        {
          arriveTime: { $exists: false },
          arriveTimeStr: {
            $gte: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(startH).padStart(2, '0')}:${String(startM).padStart(2, '0')}:00`,
            $lte: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}:59`,
          },
        },
      ];

      const query: any = {
        facilityId: facilityMatch,
        $or: timeCondition,
      };
      if (hasEnrollId) {
        query.enrollId = Number(pass.enrollId);
      } else if (hasName) {
        const escapedName = String(clientFullName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        query.staffName = new RegExp(`^${escapedName}$`, 'i');
      }

      const found = await this.attendanceModel.findOne(query).lean().exec();

      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      perDay.push({ date: dateStr, status: found ? 'onTime' : 'late' });
    }

    const onTimeCount = perDay.filter((x) => x.status === 'onTime').length;
    const lateCount = perDay.filter((x) => x.status === 'late').length;
    const attendanceStatus: 'onTime' | 'late' | 'partial' =
      lateCount === 0 ? 'onTime' : onTimeCount === 0 ? 'late' : 'partial';

    return { perDay, onTimeCount, lateCount, attendanceStatus };
  }

  async create(createClientPassDto: CreateClientPassDto, facilityId: string) {
    const facilityIdStr = typeof facilityId === 'string' ? facilityId?.trim() : String(facilityId ?? '');
    if (!facilityIdStr || !Types.ObjectId.isValid(facilityIdStr)) {
      throw new BadRequestException('Facility ID not found in token or invalid.');
    }
    const facilityIdObj = new Types.ObjectId(facilityIdStr);

    const hasEnrollId = createClientPassDto.enrollId != null && !isNaN(Number(createClientPassDto.enrollId));
    const clientIdStr = createClientPassDto.clientId?.trim();
    const hasClientId = !!clientIdStr && Types.ObjectId.isValid(clientIdStr);

    if (!hasEnrollId && !hasClientId) {
      throw new BadRequestException('Either clientId or enrollId is required.');
    }

    if (hasEnrollId) {
      // Create pass with enrollId only – no client lookup; attendance matched by enrollId
      const pass = new this.clientPassModel({
        enrollId: Number(createClientPassDto.enrollId),
        facilityId: facilityIdObj,
        startDate: new Date(createClientPassDto.startDate),
        startTime: createClientPassDto.startTime,
        endDate: new Date(createClientPassDto.endDate),
        endTime: createClientPassDto.endTime,
      });
      await pass.save();

      const populated = await this.clientPassModel
        .findById(pass._id)
        .populate('facilityId', 'name code')
        .lean()
        .exec();

      const result = addIsExpiredToPass(populated);
      if (populated) {
        const attendanceStatus = await this.getAttendanceStatusForPass(populated, null, facilityIdObj);
        if (attendanceStatus) (result as any).attendanceStatus = attendanceStatus;
      }
      return result;
    }

    // Create with clientId (optional client lookup)
    const clientIdObj = new Types.ObjectId(clientIdStr!);
    const facilityMatch = { $in: [facilityIdObj, facilityIdStr] };

    let client = await this.clientModel
      .findOne({ _id: clientIdObj, facilityId: facilityMatch })
      .exec();
    if (!client) {
      client = await this.clientModel
        .findOne({ caresId: clientIdStr, facilityId: facilityMatch })
        .exec();
    }
    const clientExists = !!client;
    if (client && !client.isActive) {
      throw new BadRequestException('Client is inactive. Only active clients can have passes.');
    }

    const pass = new this.clientPassModel({
      clientId: client ? client._id : clientIdObj,
      facilityId: facilityIdObj,
      startDate: new Date(createClientPassDto.startDate),
      startTime: createClientPassDto.startTime,
      endDate: new Date(createClientPassDto.endDate),
      endTime: createClientPassDto.endTime,
    });
    await pass.save();

    const populated = await this.clientPassModel
      .findById(pass._id)
      .populate('clientId', 'fullName email phone')
      .populate('facilityId', 'name code')
      .lean()
      .exec();

    const result = addIsExpiredToPass(populated);
    if (!clientExists) {
      (result as any).clientNotFoundInDb = true;
      (result as any).message = 'Pass created. This clientId was not found in clients collection; pass stored with given clientId.';
    }
    if (populated) {
      const clientFullName = (populated as any)?.clientId?.fullName;
      const attendanceStatus = await this.getAttendanceStatusForPass(populated, clientFullName, facilityIdObj);
      if (attendanceStatus) (result as any).attendanceStatus = attendanceStatus;
    }
    return result;
  }

  async findAllByFacility(facilityId: string) {
    const facilityIdStr = typeof facilityId === 'string' ? facilityId?.trim() : String(facilityId ?? '');
    if (!facilityIdStr || !Types.ObjectId.isValid(facilityIdStr)) {
      throw new BadRequestException('Facility ID not found in token or invalid.');
    }
    const facilityIdObj = new Types.ObjectId(facilityIdStr);
    const passes = await this.clientPassModel
      .find({ facilityId: { $in: [facilityIdObj, facilityIdStr] } })
      .populate('clientId', 'fullName email phone')
      .populate('facilityId', 'name code')
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    const withExpired = passes.map(addIsExpiredToPass);
    for (const p of withExpired) {
      const clientFullName = (p as any)?.clientId?.fullName;
      const attendanceStatus = await this.getAttendanceStatusForPass(p, clientFullName, facilityIdObj);
      if (attendanceStatus) (p as any).attendanceStatus = attendanceStatus;
    }
    return withExpired;
  }

  /** Pass history by enrollId: all passes for this enrollId in your facility. */
  async findByEnrollId(enrollId: number, facilityId: string) {
    const facilityIdStr = typeof facilityId === 'string' ? facilityId?.trim() : String(facilityId ?? '');
    if (!facilityIdStr || !Types.ObjectId.isValid(facilityIdStr)) {
      throw new BadRequestException('Facility ID not found in token or invalid.');
    }
    const facilityIdObj = new Types.ObjectId(facilityIdStr);
    const enrollIdNum = Number(enrollId);
    if (isNaN(enrollIdNum)) {
      throw new BadRequestException('Invalid enrollId');
    }

    const passes = await this.clientPassModel
      .find({ enrollId: enrollIdNum, facilityId: { $in: [facilityIdObj, facilityIdStr] } })
      .populate('clientId', 'fullName email phone')
      .populate('facilityId', 'name code')
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    const withExpired = passes.map(addIsExpiredToPass);
    for (const p of withExpired) {
      const attendanceStatus = await this.getAttendanceStatusForPass(p, (p as any)?.clientId?.fullName, facilityIdObj);
      if (attendanceStatus) (p as any).attendanceStatus = attendanceStatus;
    }
    return withExpired;
  }

  /**
   * Pass history for a client: by clientId (MongoDB ObjectId) or by enrollId (number).
   * GET /passes/client/:idOrEnrollId – id can be clientId (24 hex) or enrollId (e.g. 102333).
   */
  async findByClientIdOrEnrollId(idOrEnrollId: string, facilityId: string) {
    const str = idOrEnrollId?.trim();
    const facilityIdStr = typeof facilityId === 'string' ? facilityId?.trim() : String(facilityId ?? '');
    if (!str) {
      throw new BadRequestException('Client ID or enrollId is required');
    }
    if (!facilityIdStr || !Types.ObjectId.isValid(facilityIdStr)) {
      throw new BadRequestException('Facility ID not found in token or invalid.');
    }
    const facilityIdObj = new Types.ObjectId(facilityIdStr);
    const facilityMatch = { $in: [facilityIdObj, facilityIdStr] };

    const isEnrollId = /^\d+$/.test(str);
    const query: any = { facilityId: facilityMatch };

    if (isEnrollId) {
      query.enrollId = Number(str);
    } else if (Types.ObjectId.isValid(str)) {
      const clientIdObj = new Types.ObjectId(str);
      query.clientId = { $in: [clientIdObj, str] };
    } else {
      throw new BadRequestException('Invalid client ID or enrollId. Use MongoDB clientId (24 hex) or enrollId (number).');
    }

    const passes = await this.clientPassModel
      .find(query)
      .populate('clientId', 'fullName email phone')
      .populate('facilityId', 'name code')
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    const withExpired = passes.map(addIsExpiredToPass);
    for (const p of withExpired) {
      const clientFullName = (p as any)?.clientId?.fullName;
      const attendanceStatus = await this.getAttendanceStatusForPass(p, clientFullName, facilityIdObj);
      if (attendanceStatus) (p as any).attendanceStatus = attendanceStatus;
    }
    return withExpired;
  }
}
