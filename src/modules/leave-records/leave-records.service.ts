import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { LeaveRecord } from './entities/leave-record.entity';
import { CreateLeaveRecordDto } from './dto/create-leave-record.dto';
import { BulkCreateLeaveRecordDto } from './dto/bulk-create-leave-record.dto';

@Injectable()
export class LeaveRecordsService {
  constructor(
    @InjectRepository(LeaveRecord) private leaveRecordRepo: Repository<LeaveRecord>,
  ) { }

  async create(createLeaveRecordDto: CreateLeaveRecordDto): Promise<LeaveRecord> {
    const existing = createLeaveRecordDto.id != null
      ? await this.leaveRecordRepo.findOne({ where: { recordId: Number(createLeaveRecordDto.id) } })
      : null;
    if (existing) {
      Object.assign(existing, createLeaveRecordDto);
      return this.leaveRecordRepo.save(existing);
    }
    return this.leaveRecordRepo.save(this.leaveRecordRepo.create(createLeaveRecordDto as any)) as unknown as Promise<LeaveRecord>;
  }

  async bulkCreate(bulkCreateDto: BulkCreateLeaveRecordDto) {
    const results = { created: 0, updated: 0, errors: [] as string[] };
    for (const data of bulkCreateDto.rows) {
      try {
        const existing = data.id != null
          ? await this.leaveRecordRepo.findOne({ where: { recordId: Number(data.id) } })
          : null;
        if (existing) { Object.assign(existing, data); await this.leaveRecordRepo.save(existing); results.updated++; }
        else { await this.leaveRecordRepo.save(this.leaveRecordRepo.create(data as any)); results.created++; }
      } catch (error) { results.errors.push(`Error processing record ID ${data.id}: ${error.message}`); }
    }
    return { message: 'Leave records processed successfully', results };
  }

  async findAll(page: number = 1, limit: number = 15, shelterId?: string) {
    const where: any = {};
    if (shelterId) where.shelterId = shelterId;
    const [rows, total] = await this.leaveRecordRepo.findAndCount({ where, order: { startTimeStr: 'DESC' }, skip: (page - 1) * limit, take: limit });
    return { total, page, limit, rows };
  }

  async findById(id: number) {
    return this.leaveRecordRepo.findOne({ where: { recordId: id } });
  }

  async findByCustomerId(customerId: number) {
    return this.leaveRecordRepo.find({ where: { customerId }, order: { startTimeStr: 'DESC' } });
  }

  async findByStaffId(staffId: number) {
    return this.leaveRecordRepo.find({ where: { staffId }, order: { startTimeStr: 'DESC' } });
  }

  async findByDateRange(startDate: string, endDate: string, page: number = 1, limit: number = 15, shelterId?: string) {
    const qb = this.leaveRecordRepo.createQueryBuilder('lr')
      .where('lr.startTimeStr >= :start AND lr.startTimeStr <= :end', { start: startDate, end: endDate })
      .orderBy('lr.startTimeStr', 'DESC')
      .skip((page - 1) * limit).take(limit);
    if (shelterId) qb.andWhere('lr.shelterId = :shelterId', { shelterId });
    const [rows, total] = await qb.getManyAndCount();
    return { total, page, limit, rows };
  }

  async findByPassedStatus(passed: number) {
    return this.leaveRecordRepo.find({ where: { passed }, order: { startTimeStr: 'DESC' } });
  }
}
