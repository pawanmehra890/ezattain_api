import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, Between } from "typeorm";
import { LeaveRecord } from "./entities/leave-record.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { CreateLeaveRecordDto } from "./dto/create-leave-record.dto";
import { BulkCreateLeaveRecordDto } from "./dto/bulk-create-leave-record.dto";
import {
  CompanyListScope,
  JwtUserLike,
  applyCompanyScopeToQueryBuilder,
  buildCompanyScopeWhere,
  buildShelterCompanyIdMap,
  enrichWithCompanyIdFromShelter,
  withCompanyId,
} from "../../common/utils/company-scope.utils";

@Injectable()
export class LeaveRecordsService {
  constructor(
    @InjectRepository(LeaveRecord)
    private leaveRecordRepo: Repository<LeaveRecord>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
  ) {}

  async create(
    createLeaveRecordDto: CreateLeaveRecordDto,
    user?: JwtUserLike,
  ): Promise<LeaveRecord> {
    const payload = await enrichWithCompanyIdFromShelter(
      this.shelterRepo,
      createLeaveRecordDto,
      user,
    );
    const existing =
      createLeaveRecordDto.id != null
        ? await this.leaveRecordRepo.findOne({
            where: { recordId: Number(createLeaveRecordDto.id) },
          })
        : null;
    if (existing) {
      Object.assign(existing, payload);
      return this.leaveRecordRepo.save(existing);
    }
    return this.leaveRecordRepo.save(
      this.leaveRecordRepo.create(payload as any),
    ) as unknown as Promise<LeaveRecord>;
  }

  async bulkCreate(
    bulkCreateDto: BulkCreateLeaveRecordDto,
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
            { ...enriched, recordId: Number(r.id) },
            companyId,
          );
        }),
      );
      await this.leaveRecordRepo
        .createQueryBuilder()
        .insert()
        .into("leave_records")
        .values(values as any[])
        .orUpdate(
          [
            "staffName",
            "staffNumber",
            "departmentName",
            "leaveType",
            "startDate",
            "endDate",
            "days",
            "reason",
            "status",
            "shelterId",
            "company_id",
          ],
          ["recordId"],
        )
        .execute();
      results.updated += bulkCreateDto.rows.length;
    } catch (error) {
      results.errors.push(`Bulk upsert error: ${error.message}`);
    }
    return { message: "Leave records processed successfully", results };
  }

  async findAll(
    page: number = 1,
    limit: number = 15,
    scope: CompanyListScope = {},
  ) {
    const where: any = { ...buildCompanyScopeWhere(scope) };
    const [rows, total] = await this.leaveRecordRepo.findAndCount({
      where,
      order: { startTimeStr: "DESC" },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { total, page, limit, rows };
  }

  async findById(id: number) {
    return this.leaveRecordRepo.findOne({ where: { recordId: id } });
  }

  async findByCustomerId(customerId: number) {
    return this.leaveRecordRepo.find({
      where: { customerId },
      order: { startTimeStr: "DESC" },
    });
  }

  async findByStaffId(staffId: number) {
    return this.leaveRecordRepo.find({
      where: { staffId },
      order: { startTimeStr: "DESC" },
    });
  }

  async findByDateRange(
    startDate: string,
    endDate: string,
    page: number = 1,
    limit: number = 15,
    scope: CompanyListScope = {},
  ) {
    const qb = this.leaveRecordRepo
      .createQueryBuilder("lr")
      .where("lr.startTimeStr >= :start AND lr.startTimeStr <= :end", {
        start: startDate,
        end: endDate,
      })
      .orderBy("lr.startTimeStr", "DESC")
      .skip((page - 1) * limit)
      .take(limit);
    applyCompanyScopeToQueryBuilder(qb, "lr", scope);
    const [rows, total] = await qb.getManyAndCount();
    return { total, page, limit, rows };
  }

  async findByPassedStatus(passed: number) {
    return this.leaveRecordRepo.find({
      where: { passed },
      order: { startTimeStr: "DESC" },
    });
  }
}
