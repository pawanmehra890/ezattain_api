import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { MonthReport } from "./entities/month-report.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { CreateMonthReportDto } from "./dto/create-month-report.dto";
import { BulkCreateMonthReportDto } from "./dto/bulk-create-month-report.dto";
import {
  CompanyListScope,
  JwtUserLike,
  applyCompanyScopeToQueryBuilder,
  buildShelterCompanyIdMap,
  enrichWithCompanyIdFromShelter,
  withCompanyId,
} from "../../common/utils/company-scope.utils";

@Injectable()
export class MonthReportsService {
  constructor(
    @InjectRepository(MonthReport)
    private monthReportRepo: Repository<MonthReport>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
  ) {}

  async create(
    createMonthReportDto: CreateMonthReportDto,
    user?: JwtUserLike,
  ): Promise<MonthReport> {
    const payload = await enrichWithCompanyIdFromShelter(
      this.shelterRepo,
      createMonthReportDto,
      user,
    );
    const existing =
      createMonthReportDto.id != null
        ? await this.monthReportRepo.findOne({
            where: { reportId: Number(createMonthReportDto.id) },
          })
        : null;
    if (existing) {
      Object.assign(existing, payload);
      return this.monthReportRepo.save(existing);
    }
    return this.monthReportRepo.save(
      this.monthReportRepo.create(payload as any),
    ) as unknown as Promise<MonthReport>;
  }

  async bulkCreate(
    bulkCreateDto: BulkCreateMonthReportDto,
    user?: JwtUserLike,
  ) {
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
      await this.monthReportRepo
        .createQueryBuilder()
        .insert()
        .into("month_reports")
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
            "month",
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
    return { message: "Month report records processed successfully", results };
  }

  async findAll(
    page: number = 1,
    limit: number = 15,
    scope: CompanyListScope = {},
    month?: string,
    search?: string,
    departmentIds?: number[],
  ) {
    const qb = this.monthReportRepo.createQueryBuilder("mr");

    applyCompanyScopeToQueryBuilder(qb, "mr", scope);
    if (month) qb.andWhere("mr.month = :month", { month });
    if (search) {
      qb.andWhere(
        "(mr.staffName ILIKE :search OR mr.staffNumber ILIKE :search)",
        { search: `%${search}%` },
      );
    }
    if (departmentIds && departmentIds.length > 0) {
      qb.andWhere("mr.departmentName IN (:...deptNames)", {
        deptNames: departmentIds.map(String),
      });
    }

    qb.orderBy("mr.month", "DESC")
      .skip((page - 1) * limit)
      .take(limit);
    const [rows, total] = await qb.getManyAndCount();
    return { total, page, limit, rows };
  }

  async findById(id: number) {
    return this.monthReportRepo.findOne({ where: { reportId: id } });
  }

  async findByCustomerId(customerId: number) {
    return this.monthReportRepo.find({
      where: { customerId },
      order: { month: "DESC" },
    });
  }

  async findByStaffId(staffId: number) {
    return this.monthReportRepo.find({
      where: { staffId },
      order: { month: "DESC" },
    });
  }

  async findByMonth(month: string) {
    return this.monthReportRepo.find({
      where: { month },
      order: { staffName: "ASC" },
    });
  }

  async findByDepartmentName(departmentName: string) {
    return this.monthReportRepo.find({
      where: { departmentName },
      order: { month: "DESC" },
    });
  }
}
