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
    if (!bulkCreateDto.rows.length) return { message: 'No records to process', results };
    try {
      await this.dayReportRepo
        .createQueryBuilder()
        .insert()
        .into('day_reports')
        .values(bulkCreateDto.rows.map(r => ({ ...r, reportId: Number(r.id) })) as any[])
        .orUpdate(['staffName', 'staffNumber', 'departmentName', 'workHour', 'should',
          'ontime', 'late', 'lateMinute', 'absent', 'absentHour', 'leave', 'leaveHour',
          'day', 'dateStr', 'shelterId'], ['reportId'])
        .execute();
      results.updated += bulkCreateDto.rows.length;
    } catch (error) { results.errors.push(`Bulk upsert error: ${error.message}`); }
    return { message: 'Day report records processed successfully', results };
  }

  async findAll(
    page: number = 1,
    limit: number = 15,
    shelterId?: string,
    startDate?: string,
    endDate?: string,
    search?: string,
    departmentIds?: number[],
    late?: number,
    lv?: number,
    absent?: number,
    overtime?: number,
    leave?: number,
  ) {
    const qb = this.dayReportRepo.createQueryBuilder('dr');

    if (shelterId) qb.andWhere('dr.shelterId = :shelterId', { shelterId });
    if (startDate) qb.andWhere('dr.dateStr >= :startDate', { startDate });
    if (endDate) qb.andWhere('dr.dateStr <= :endDate', { endDate });
    if (search) {
      qb.andWhere('(dr.staffName ILIKE :search OR dr.staffNumber ILIKE :search)', { search: `%${search}%` });
    }
    if (departmentIds && departmentIds.length > 0) {
      qb.andWhere('dr.departmentId IN (:...departmentIds)', { departmentIds });
    }
    if (late === 1) qb.andWhere('dr.totalLate > 0');
    if (lv === 1) qb.andWhere('dr.totalLv > 0');
    if (absent === 1) qb.andWhere('dr.totalAbsent > 0');
    if (overtime === 1) qb.andWhere('(dr.totalNormalOvertimeHour > 0 OR dr.totalWeekendOvertimeHour > 0 OR dr.totalHolidayOvertimeHour > 0)');
    if (leave === 1) qb.andWhere('dr.totalLeave > 0');

    qb.orderBy('dr.dateStr', 'DESC').skip((page - 1) * limit).take(limit);
    const [rows, total] = await qb.getManyAndCount();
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
