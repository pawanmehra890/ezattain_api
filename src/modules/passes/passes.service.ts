import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { ClientPass } from './entities/client-pass.entity';
import { Client } from '../clients/entities/client.entity';
import { Attendance } from '../attendance/entities/attendance.entity';
import { CreateClientPassDto } from './dto/create-client-pass.dto';

export interface PassAttendanceDay { date: string; status: 'onTime' | 'late'; }
export interface PassAttendanceStatus { perDay: PassAttendanceDay[]; onTimeCount: number; lateCount: number; attendanceStatus: 'onTime' | 'late' | 'partial'; }

function isPassExpired(endDate: Date, endTime: string): boolean {
  const d = new Date(endDate);
  const [h, m] = endTime.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return Date.now() > d.getTime();
}

function addIsExpired(pass: any): any {
  return { ...pass, isExpired: isPassExpired(pass.endDate, pass.endTime) };
}

@Injectable()
export class PassesService {
  constructor(
    @InjectRepository(ClientPass) private passRepo: Repository<ClientPass>,
    @InjectRepository(Client) private clientRepo: Repository<Client>,
    @InjectRepository(Attendance) private attendanceRepo: Repository<Attendance>,
  ) { }

  private async getAttendanceStatusForPass(
    pass: { startDate: Date; endDate: Date; startTime: string; endTime: string; enrollId?: number },
    clientFullName: string | null | undefined,
    shelterId: string,
  ): Promise<PassAttendanceStatus | null> {
    const hasEnrollId = pass.enrollId != null && !isNaN(Number(pass.enrollId));
    const hasName = clientFullName && typeof clientFullName === 'string' && clientFullName.trim().length > 0;
    if (!hasEnrollId && !hasName) return null;

    const start = new Date(pass.startDate);
    const end = new Date(pass.endDate);
    const [startH, startM] = pass.startTime.split(':').map(Number);
    const [endH, endM] = pass.endTime.split(':').map(Number);
    const perDay: PassAttendanceDay[] = [];

    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const windowStart = new Date(d); windowStart.setHours(startH, startM, 0, 0);
      const windowEnd = new Date(d); windowEnd.setHours(endH, endM, 0, 0);
      const windowStartMs = windowStart.getTime();
      const windowEndMs = windowEnd.getTime();

      const qb = this.attendanceRepo.createQueryBuilder('a')
        .where('a.shelterId = :shelterId', { shelterId })
        .andWhere('a.arriveTime >= :wStart AND a.arriveTime <= :wEnd', { wStart: windowStartMs, wEnd: windowEndMs })
        .take(1);

      if (hasEnrollId) qb.andWhere('a.enrollId = :enrollId', { enrollId: Number(pass.enrollId) });
      else if (hasName) qb.andWhere('LOWER(a.staffName) = LOWER(:name)', { name: clientFullName });

      const found = await qb.getOne();
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      perDay.push({ date: dateStr, status: found ? 'onTime' : 'late' });
    }

    const onTimeCount = perDay.filter(x => x.status === 'onTime').length;
    const lateCount = perDay.filter(x => x.status === 'late').length;
    const attendanceStatus: 'onTime' | 'late' | 'partial' = lateCount === 0 ? 'onTime' : onTimeCount === 0 ? 'late' : 'partial';
    return { perDay, onTimeCount, lateCount, attendanceStatus };
  }

  async create(createClientPassDto: CreateClientPassDto, shelterId: string) {
    if (!shelterId) throw new BadRequestException('Shelter ID not found in token or invalid.');
    const hasEnrollId = createClientPassDto.enrollId != null && !isNaN(Number(createClientPassDto.enrollId));
    const hasClientId = !!createClientPassDto.clientId?.trim();
    if (!hasEnrollId && !hasClientId) throw new BadRequestException('Either clientId or enrollId is required.');

    if (hasEnrollId) {
      const pass = this.passRepo.create({ enrollId: Number(createClientPassDto.enrollId), shelterId, startDate: new Date(createClientPassDto.startDate), startTime: createClientPassDto.startTime, endDate: new Date(createClientPassDto.endDate), endTime: createClientPassDto.endTime });
      const saved = await this.passRepo.save(pass);
      const result = addIsExpired(saved);
      const attendanceStatus = await this.getAttendanceStatusForPass(saved, null, shelterId);
      if (attendanceStatus) (result as any).attendanceStatus = attendanceStatus;
      return result;
    }

    const clientIdStr = createClientPassDto.clientId!.trim();
    let client = await this.clientRepo.findOne({ where: { id: clientIdStr, shelterId } });
    if (!client) client = await this.clientRepo.findOne({ where: { caresId: clientIdStr, shelterId } });
    const clientExists = !!client;
    if (client && !client.isActive) throw new BadRequestException('Client is inactive. Only active clients can have passes.');

    const pass = this.passRepo.create({ clientId: client?.id || clientIdStr, shelterId, startDate: new Date(createClientPassDto.startDate), startTime: createClientPassDto.startTime, endDate: new Date(createClientPassDto.endDate), endTime: createClientPassDto.endTime });
    const saved = await this.passRepo.save(pass);

    const result = addIsExpired(saved) as any;
    if (!clientExists) { result.clientNotFoundInDb = true; result.message = 'Pass created. ClientId was not found in clients collection.'; }
    if (client) {
      const attendanceStatus = await this.getAttendanceStatusForPass(saved, client.fullName, shelterId);
      if (attendanceStatus) result.attendanceStatus = attendanceStatus;
    }
    return result;
  }

  async findAllByShelter(shelterId: string) {
    if (!shelterId) throw new BadRequestException('Shelter ID not found in token or invalid.');
    const passes = await this.passRepo.find({ where: { shelterId }, order: { createdAt: 'DESC' } });
    const withExpired = passes.map(addIsExpired);
    for (const p of withExpired) {
      const client = (p as any).clientId ? await this.clientRepo.findOne({ where: { id: (p as any).clientId } }) : null;
      const attendanceStatus = await this.getAttendanceStatusForPass(p, client?.fullName, shelterId);
      if (attendanceStatus) (p as any).attendanceStatus = attendanceStatus;
    }
    return withExpired;
  }

  async findByEnrollId(enrollId: number, shelterId: string) {
    if (!shelterId) throw new BadRequestException('Shelter ID not found in token or invalid.');
    const enrollIdNum = Number(enrollId);
    if (isNaN(enrollIdNum)) throw new BadRequestException('Invalid enrollId');
    const passes = await this.passRepo.find({ where: { enrollId: enrollIdNum, shelterId }, order: { createdAt: 'DESC' } });
    const withExpired = passes.map(addIsExpired);
    for (const p of withExpired) {
      const attendanceStatus = await this.getAttendanceStatusForPass(p, null, shelterId);
      if (attendanceStatus) (p as any).attendanceStatus = attendanceStatus;
    }
    return withExpired;
  }

  async findByClientIdOrEnrollId(idOrEnrollId: string, shelterId: string) {
    const str = idOrEnrollId?.trim();
    if (!str) throw new BadRequestException('Client ID or enrollId is required');
    if (!shelterId) throw new BadRequestException('Shelter ID not found in token or invalid.');

    const isEnrollId = /^\d+$/.test(str);
    let passes: ClientPass[];

    if (isEnrollId) {
      passes = await this.passRepo.find({ where: { enrollId: Number(str), shelterId }, order: { createdAt: 'DESC' } });
    } else {
      passes = await this.passRepo.find({ where: { clientId: str, shelterId }, order: { createdAt: 'DESC' } });
    }

    const withExpired = passes.map(addIsExpired);
    for (const p of withExpired) {
      const client = (p as any).clientId ? await this.clientRepo.findOne({ where: { id: (p as any).clientId } }) : null;
      const attendanceStatus = await this.getAttendanceStatusForPass(p, client?.fullName, shelterId);
      if (attendanceStatus) (p as any).attendanceStatus = attendanceStatus;
    }
    return withExpired;
  }
}
