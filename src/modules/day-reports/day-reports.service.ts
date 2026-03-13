import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DayReport } from './entities/day-report.entity';
import { CreateDayReportDto } from './dto/create-day-report.dto';
import { BulkCreateDayReportDto } from './dto/bulk-create-day-report.dto';

@Injectable()
export class DayReportsService {
  constructor(
    @InjectRepository(DayReport) private dayReportRepo: Repository<DayReport>,
  ) {}

  async create(createDayReportDto: CreateDayReportDto): Promise<DayReport> {
    const existing = createDayReportDto.id != null
      ? await this.dayReportRepo.findOne({ where: { reportId: Number(createDayReportDto.id) } })
      : null;
    if (existing) { Object.assign(existing, createDayReportDto); return this.dayReportRepo.save(existing); }
    return this.dayReportRepo.save(this.dayReportRepo.create(createDayReportDto as any)) as unknown as Promise<DayReport>;
  }

  async bulkCreate(bulkCreateDto: BulkCreateDayReportDto) {
    const results = { created: 0, updated: 0, errors: [] as string[] };
    for (const data of bulkCreateDto.rows) {
      try {
        const existing = data.id != null
          ? await this.dayReportRepo.findOne({ where: { reportId: Number(data.id) } })
          : null;
        if (existing) { Object.assign(existing, data); await this.dayReportRepo.save(existing); results.updated++; }
        else { await this.dayReportRepo.save(this.dayReportRepo.create(data as any)); results.created++; }
      } catch (error) { results.errors.push(`Error processing record ID ${data.id}: ${error.message}`); }
    }
    return { message: 'Day report records processed successfully', results };
  }

  async findAll(page: number = 1, limit: number = 15, shelterId?: string) {
    const where: any = {};
    if (shelterId) where.shelterId = shelterId;
    const [rows, total] = await this.dayReportRepo.findAndCount({ where, order: { dateStr: 'DESC' }, skip: (page - 1) * limit, take: limit });
    return { total, page, limit, rows };
  }

  async findById(id: number) {
    return this.dayReportRepo.findOne({ where: { reportId: id } });
  }

  async findByCustomerId(customerId: number) {
    return this.dayReportRepo.find({ where: { customerId }, order: { dateStr: 'DESC' } });
  }

  async findByStaffId(staffId: number) {
    return this.dayReportRepo.find({ where: { staffId }, order: { dateStr: 'DESC' } });
  }

  async findByDateRange(startDate: string, endDate: string, page: number = 1, limit: number = 15, shelterId?: string) {
    const qb = this.dayReportRepo.createQueryBuilder('dr')
      .where('dr.dateStr >= :start AND dr.dateStr <= :end', { start: startDate, end: endDate })
      .orderBy('dr.dateStr', 'DESC')
      .skip((page - 1) * limit).take(limit);
    if (shelterId) qb.andWhere('dr.shelterId = :shelterId', { shelterId });
    const [rows, total] = await qb.getManyAndCount();
    return { total, page, limit, rows };
  }

  async findByDepartmentId(departmentId: number) {
    return this.dayReportRepo.find({ where: { departmentId }, order: { dateStr: 'DESC' } });
  }
}
