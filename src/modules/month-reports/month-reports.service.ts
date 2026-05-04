import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MonthReport } from './entities/month-report.entity';
import { CreateMonthReportDto } from './dto/create-month-report.dto';
import { BulkCreateMonthReportDto } from './dto/bulk-create-month-report.dto';

@Injectable()
export class MonthReportsService {
  constructor(
    @InjectRepository(MonthReport) private monthReportRepo: Repository<MonthReport>,
  ) {}

  async create(createMonthReportDto: CreateMonthReportDto): Promise<MonthReport> {
    const existing = createMonthReportDto.id != null
      ? await this.monthReportRepo.findOne({ where: { reportId: Number(createMonthReportDto.id) } })
      : null;
    if (existing) { Object.assign(existing, createMonthReportDto); return this.monthReportRepo.save(existing); }
    return this.monthReportRepo.save(this.monthReportRepo.create(createMonthReportDto as any)) as unknown as Promise<MonthReport>;
  }

  async bulkCreate(bulkCreateDto: BulkCreateMonthReportDto) {
    const results = { created: 0, updated: 0, errors: [] as string[] };
    if (!bulkCreateDto.rows.length) return { message: 'No records to process', results };
    try {
      await this.monthReportRepo
        .createQueryBuilder()
        .insert()
        .into('month_reports')
        .values(bulkCreateDto.rows.map(r => ({ ...r, reportId: Number(r.id) })) as any[])
        .orUpdate(['staffName', 'staffNumber', 'departmentName', 'workHour', 'should',
          'ontime', 'late', 'lateMinute', 'absent', 'absentHour', 'leave', 'leaveHour',
          'month', 'shelterId'], ['reportId'])
        .execute();
      results.updated += bulkCreateDto.rows.length;
    } catch (error) { results.errors.push(`Bulk upsert error: ${error.message}`); }
    return { message: 'Month report records processed successfully', results };
  }

  async findAll(
    page: number = 1,
    limit: number = 15,
    shelterId?: string,
    month?: string,
    search?: string,
    departmentIds?: number[],
  ) {
    const qb = this.monthReportRepo.createQueryBuilder('mr');

    if (shelterId) qb.andWhere('mr.shelterId = :shelterId', { shelterId });
    if (month) qb.andWhere('mr.month = :month', { month });
    if (search) {
      qb.andWhere('(mr.staffName ILIKE :search OR mr.staffNumber ILIKE :search)', { search: `%${search}%` });
    }
    if (departmentIds && departmentIds.length > 0) {
      qb.andWhere('mr.departmentName IN (:...deptNames)', { deptNames: departmentIds.map(String) });
    }

    qb.orderBy('mr.month', 'DESC').skip((page - 1) * limit).take(limit);
    const [rows, total] = await qb.getManyAndCount();
    return { total, page, limit, rows };
  }

  async findById(id: number) {
    return this.monthReportRepo.findOne({ where: { reportId: id } });
  }

  async findByCustomerId(customerId: number) {
    return this.monthReportRepo.find({ where: { customerId }, order: { month: 'DESC' } });
  }

  async findByStaffId(staffId: number) {
    return this.monthReportRepo.find({ where: { staffId }, order: { month: 'DESC' } });
  }

  async findByMonth(month: string) {
    return this.monthReportRepo.find({ where: { month }, order: { staffName: 'ASC' } });
  }

  async findByDepartmentName(departmentName: string) {
    return this.monthReportRepo.find({ where: { departmentName }, order: { month: 'DESC' } });
  }
}
