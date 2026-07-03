import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { DayReport } from "./entities/day-report.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { CreateDayReportDto } from "./dto/create-day-report.dto";
import { BulkCreateDayReportDto } from "./dto/bulk-create-day-report.dto";
import {
  CompanyListScope,
  JwtUserLike,
  applyCompanyScopeToQueryBuilder,
  buildShelterCompanyIdMap,
  enrichWithCompanyIdFromShelter,
  withCompanyId,
} from "../../common/utils/company-scope.utils";

@Injectable()
export class DayReportsService {
  constructor(
    @InjectRepository(DayReport) private dayReportRepo: Repository<DayReport>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
  ) {}

  async create(
    createDayReportDto: CreateDayReportDto,
    user?: JwtUserLike,
  ): Promise<DayReport> {
    const payload = await enrichWithCompanyIdFromShelter(
      this.shelterRepo,
      createDayReportDto,
      user,
    );
    const existing =
      createDayReportDto.id != null
        ? await this.dayReportRepo.findOne({
            where: { reportId: Number(createDayReportDto.id) },
          })
        : null;
    if (existing) {
      Object.assign(existing, payload);
      return this.dayReportRepo.save(existing);
    }
    return this.dayReportRepo.save(
      this.dayReportRepo.create(payload as any),
    ) as unknown as Promise<DayReport>;
  }

  async bulkCreate(bulkCreateDto: BulkCreateDayReportDto, user?: JwtUserLike) {
    const results = { created: 0, updated: 0, errors: [] as string[] };
    if (!bulkCreateDto.rows.length)
      return { message: "No records to process", results };
    const shelterIds = [
      ...new Set(
        bulkCreateDto.rows
          .map((r) => (r as { shelterId?: string }).shelterId)
          .filter(Boolean),
      ),
    ] as string[];
    const shelterCompanyMap = await buildShelterCompanyIdMap(
      this.shelterRepo,
      shelterIds,
    );
    const defaultCompanyId =
      user?.role === "company" && user.userId ? user.userId : undefined;
    try {
      const values = await Promise.all(
        bulkCreateDto.rows.map(async (r) => {
          const enriched = await enrichWithCompanyIdFromShelter(
            this.shelterRepo,
            r,
            user,
            shelterCompanyMap,
          );
          const companyId =
            enriched.companyId ||
            defaultCompanyId ||
            ((r as { shelterId?: string }).shelterId
              ? shelterCompanyMap.get((r as { shelterId?: string }).shelterId!)
              : undefined);
          return withCompanyId(
            { ...enriched, reportId: Number(r.id) },
            companyId,
          );
        }),
      );
      await this.dayReportRepo
        .createQueryBuilder()
        .insert()
        .into("day_reports")
        .values(values as any[])
        .orUpdate(
          [
            "staffName",
            "staffNumber",
            "departmentName",
            "workHour",
            "should",
            "ontime",
            "late",
            "lateMinute",
            "absent",
            "absentHour",
            "leave",
            "leaveHour",
            "day",
            "dateStr",
            "shelterId",
            "company_id",
          ],
          ["reportId"],
        )
        .execute();
      results.updated += bulkCreateDto.rows.length;
    } catch (error) {
      results.errors.push(`Bulk upsert error: ${error.message}`);
    }
    return { message: "Day report records processed successfully", results };
  }

  async findAll(
    page: number = 1,
    limit: number = 15,
    scope: CompanyListScope = {},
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
    const qb = this.dayReportRepo.createQueryBuilder("dr");

    applyCompanyScopeToQueryBuilder(qb, "dr", scope);
    if (startDate) qb.andWhere("dr.dateStr >= :startDate", { startDate });
    if (endDate) qb.andWhere("dr.dateStr <= :endDate", { endDate });
    if (search) {
      qb.andWhere(
        "(dr.staffName ILIKE :search OR dr.staffNumber ILIKE :search)",
        { search: `%${search}%` },
      );
    }
    if (departmentIds && departmentIds.length > 0) {
      qb.andWhere("dr.departmentId IN (:...departmentIds)", { departmentIds });
    }
    if (late === 1) qb.andWhere("dr.totalLate > 0");
    if (lv === 1) qb.andWhere("dr.totalLv > 0");
    if (absent === 1) qb.andWhere("dr.totalAbsent > 0");
    if (overtime === 1)
      qb.andWhere(
        "(dr.totalNormalOvertimeHour > 0 OR dr.totalWeekendOvertimeHour > 0 OR dr.totalHolidayOvertimeHour > 0)",
      );
    if (leave === 1) qb.andWhere("dr.totalLeave > 0");

    qb.orderBy("dr.dateStr", "DESC")
      .skip((page - 1) * limit)
      .take(limit);
    const [rows, total] = await qb.getManyAndCount();
    return { total, page, limit, rows };
  }

  async findById(id: number) {
    return this.dayReportRepo.findOne({ where: { reportId: id } });
  }

  async findByCustomerId(customerId: number) {
    return this.dayReportRepo.find({
      where: { customerId },
      order: { dateStr: "DESC" },
    });
  }

  async findByStaffId(staffId: number) {
    return this.dayReportRepo.find({
      where: { staffId },
      order: { dateStr: "DESC" },
    });
  }

  async findByDateRange(
    startDate: string,
    endDate: string,
    page: number = 1,
    limit: number = 15,
    scope: CompanyListScope = {},
  ) {
    const qb = this.dayReportRepo
      .createQueryBuilder("dr")
      .where("dr.dateStr >= :start AND dr.dateStr <= :end", {
        start: startDate,
        end: endDate,
      })
      .orderBy("dr.dateStr", "DESC")
      .skip((page - 1) * limit)
      .take(limit);
    applyCompanyScopeToQueryBuilder(qb, "dr", scope);
    const [rows, total] = await qb.getManyAndCount();
    return { total, page, limit, rows };
  }

  async findByDepartmentId(departmentId: number) {
    return this.dayReportRepo.find({
      where: { departmentId },
      order: { dateStr: "DESC" },
    });
  }
}
