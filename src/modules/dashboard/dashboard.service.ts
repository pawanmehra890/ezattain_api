import { BadRequestException, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, IsNull } from "typeorm";
import { isAdminRole } from "../../common/utils/role.utils";
import { CompanyListScope } from "../../common/utils/company-scope.utils";
import { Shelter } from "../shelters/entities/shelter.entity";
import { Employee } from "../employees/entities/employee.entity";
import { Device } from "../devices/entities/device.entity";
import { Room } from "../rooms/entities/room.entity";
import { Attendance } from "../attendance/entities/attendance.entity";
import { CheckInCheckOut } from "../check-in-check-out/entities/check-in-check-out.entity";
import { StaffUser } from "../users/entities/user.entity";
import { Department } from "../departments/entities/department.entity";
import { LeaveRecord } from "../leave-records/entities/leave-record.entity";
import { DayReport } from "../day-reports/entities/day-report.entity";
import { MonthReport } from "../month-reports/entities/month-report.entity";
import { WorkOrder } from "../work-orders/entities/work-order.entity";

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(Employee) private employeeRepo: Repository<Employee>,
    @InjectRepository(Device) private deviceRepo: Repository<Device>,
    @InjectRepository(Room) private roomRepo: Repository<Room>,
    @InjectRepository(Attendance)
    private attendanceRepo: Repository<Attendance>,
    @InjectRepository(CheckInCheckOut)
    private checkInCheckOutRepo: Repository<CheckInCheckOut>,
    @InjectRepository(StaffUser) private staffUserRepo: Repository<StaffUser>,
    @InjectRepository(Department)
    private departmentRepo: Repository<Department>,
    @InjectRepository(LeaveRecord)
    private leaveRecordRepo: Repository<LeaveRecord>,
    @InjectRepository(DayReport) private dayReportRepo: Repository<DayReport>,
    @InjectRepository(MonthReport)
    private monthReportRepo: Repository<MonthReport>,
    @InjectRepository(WorkOrder) private workOrderRepo: Repository<WorkOrder>,
  ) {}

  // Helper: count beds with a condition from JSONB column
  private async countBeds(
    shelterIds?: string[],
    condition?: "occupied" | "outOfOrder",
  ): Promise<number> {
    const qb = this.roomRepo
      .createQueryBuilder("r")
      .where("r.deletedAt IS NULL");
    if (shelterIds?.length)
      qb.andWhere("r.shelterId IN (:...shelterIds)", { shelterIds });

    if (condition === "occupied") {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM jsonb_array_elements(r.beds) AS b WHERE (b->>'assignedUserId') IS NOT NULL AND (b->>'assignedUserId') != '')`,
      );
    } else if (condition === "outOfOrder") {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM jsonb_array_elements(r.beds) AS b WHERE b->>'status' = 'out of order')`,
      );
    }

    if (!condition) {
      const result = await this.roomRepo.query(
        shelterIds?.length
          ? `SELECT COALESCE(SUM(jsonb_array_length(beds)), 0) as total FROM rooms WHERE "deletedAt" IS NULL AND "shelterId" = ANY($1)`
          : `SELECT COALESCE(SUM(jsonb_array_length(beds)), 0) as total FROM rooms WHERE "deletedAt" IS NULL`,
        shelterIds?.length ? [shelterIds] : [],
      );
      return parseInt(result[0]?.total, 10) || 0;
    }

    if (condition === "occupied") {
      const result = await this.roomRepo.query(
        shelterIds?.length
          ? `SELECT COUNT(*) as total FROM rooms r, jsonb_array_elements(r.beds) b WHERE r."deletedAt" IS NULL AND r."shelterId" = ANY($1) AND (b->>'assignedUserId') IS NOT NULL AND (b->>'assignedUserId') != ''`
          : `SELECT COUNT(*) as total FROM rooms r, jsonb_array_elements(r.beds) b WHERE r."deletedAt" IS NULL AND (b->>'assignedUserId') IS NOT NULL AND (b->>'assignedUserId') != ''`,
        shelterIds?.length ? [shelterIds] : [],
      );
      return parseInt(result[0]?.total, 10) || 0;
    }

    const result = await this.roomRepo.query(
      shelterIds?.length
        ? `SELECT COUNT(*) as total FROM rooms r, jsonb_array_elements(r.beds) b WHERE r."deletedAt" IS NULL AND r."shelterId" = ANY($1) AND b->>'status' = 'out of order'`
        : `SELECT COUNT(*) as total FROM rooms r, jsonb_array_elements(r.beds) b WHERE r."deletedAt" IS NULL AND b->>'status' = 'out of order'`,
      shelterIds?.length ? [shelterIds] : [],
    );
    return parseInt(result[0]?.total, 10) || 0;
  }

  async getAdminDashboard(filterShelterId?: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const shelterIds = filterShelterId ? [filterShelterId] : undefined;

    const [
      totalShelters,
      activeShelters,
      totalEmployees,
      activeEmployees,
      totalClients,
      totalDevices,
      totalRooms,
      totalDepartments,
      totalAttendance,
      totalWorkOrders,
      totalLeaveRecords,
      totalDayReports,
      totalMonthReports,
      todayAttendance,
      recentAttendance,
      totalCheckIns,
      todayCheckIns,
    ] = await Promise.all([
      shelterIds
        ? this.shelterRepo.count({ where: { id: filterShelterId } })
        : this.shelterRepo.count(),
      shelterIds
        ? this.shelterRepo.count({
            where: { id: filterShelterId, isActive: true },
          })
        : this.shelterRepo.count({ where: { isActive: true } }),
      shelterIds
        ? this.employeeRepo.count({
            where: { shelterId: filterShelterId, isDeleted: false },
          })
        : this.employeeRepo.count({ where: { isDeleted: false } }),
      shelterIds
        ? this.employeeRepo.count({
            where: {
              shelterId: filterShelterId,
              isActive: true,
              status: "active",
              isDeleted: false,
            },
          })
        : this.employeeRepo.count({
            where: { isActive: true, status: "active", isDeleted: false },
          }),
      shelterIds
        ? this.staffUserRepo.count({ where: { shelterId: filterShelterId } })
        : this.staffUserRepo.count(),
      shelterIds
        ? this.deviceRepo.count({ where: { shelterId: filterShelterId } })
        : this.deviceRepo.count(),
      shelterIds
        ? this.roomRepo.count({
            where: { shelterId: filterShelterId, deletedAt: IsNull() },
          })
        : this.roomRepo.count({ where: { deletedAt: IsNull() } }),
      this.departmentRepo.count(),
      shelterIds
        ? this.attendanceRepo.count({ where: { shelterId: filterShelterId } })
        : this.attendanceRepo.count(),
      shelterIds
        ? this.workOrderRepo.count({ where: { shelterId: filterShelterId } })
        : this.workOrderRepo.count(),
      this.leaveRecordRepo.count(),
      this.dayReportRepo.count(),
      this.monthReportRepo.count(),
      shelterIds
        ? this.attendanceRepo
            .createQueryBuilder("a")
            .where(
              "a.shelterId = :shelterId AND a.createdAt >= :today AND a.createdAt < :tomorrow",
              { shelterId: filterShelterId, today, tomorrow },
            )
            .getCount()
        : this.attendanceRepo
            .createQueryBuilder("a")
            .where("a.createdAt >= :today AND a.createdAt < :tomorrow", {
              today,
              tomorrow,
            })
            .getCount(),
      shelterIds
        ? this.attendanceRepo
            .createQueryBuilder("a")
            .where("a.shelterId = :shelterId AND a.createdAt >= :ago", {
              shelterId: filterShelterId,
              ago: sevenDaysAgo,
            })
            .getCount()
        : this.attendanceRepo
            .createQueryBuilder("a")
            .where("a.createdAt >= :ago", { ago: sevenDaysAgo })
            .getCount(),
      shelterIds
        ? this.checkInCheckOutRepo.count({
            where: { shelterId: filterShelterId, action: "check-in" },
          })
        : this.checkInCheckOutRepo.count({ where: { action: "check-in" } }),
      shelterIds
        ? this.checkInCheckOutRepo
            .createQueryBuilder("c")
            .where(
              "c.shelterId = :shelterId AND c.action = 'check-in' AND c.createdAt >= :today AND c.createdAt < :tomorrow",
              { shelterId: filterShelterId, today, tomorrow },
            )
            .getCount()
        : this.checkInCheckOutRepo
            .createQueryBuilder("c")
            .where(
              "c.action = 'check-in' AND c.createdAt >= :today AND c.createdAt < :tomorrow",
              { today, tomorrow },
            )
            .getCount(),
    ]);

    const [totalBeds, occupiedBeds, outOfOrderBeds] = await Promise.all([
      this.countBeds(shelterIds),
      this.countBeds(shelterIds, "occupied"),
      this.countBeds(shelterIds, "outOfOrder"),
    ]);

    const shelters = await this.shelterRepo.find({
      ...(filterShelterId ? { where: { id: filterShelterId } } : {}),
      select: ["id", "name", "code", "isActive"],
    });
    const sheltersWithStats = await Promise.all(
      shelters.map(async (shelter) => {
        const [employees, clients, devices, rooms, attendance] =
          await Promise.all([
            this.employeeRepo.count({
              where: { shelterId: shelter.id, isDeleted: false },
            }),
            this.staffUserRepo.count({ where: { shelterId: shelter.id } }),
            this.deviceRepo.count({ where: { shelterId: shelter.id } }),
            this.roomRepo.count({
              where: { shelterId: shelter.id, deletedAt: IsNull() },
            }),
            this.attendanceRepo.count({ where: { shelterId: shelter.id } }),
          ]);
        return {
          shelterId: shelter.id,
          name: shelter.name,
          code: shelter.code,
          isActive: shelter.isActive,
          employees,
          clients,
          devices,
          rooms,
          attendance,
        };
      }),
    );

    return {
      role: "admin",
      summary: {
        shelters: {
          total: totalShelters,
          active: activeShelters,
          inactive: totalShelters - activeShelters,
        },
        employees: {
          total: totalEmployees,
          active: activeEmployees,
          inactive: totalEmployees - activeEmployees,
        },
        clients: { total: totalClients, active: totalClients, inactive: 0 },
        users: { total: totalClients },
        devices: { total: totalDevices },
        rooms: {
          total: totalRooms,
          totalBeds,
          occupied: occupiedBeds,
          available: totalBeds - occupiedBeds - outOfOrderBeds,
          outOfOrder: outOfOrderBeds,
        },
        departments: { total: totalDepartments },
        attendance: {
          total: totalAttendance,
          today: todayAttendance,
          last7Days: recentAttendance,
        },
        checkIns: { total: totalCheckIns, today: todayCheckIns },
        leaveRecords: { total: totalLeaveRecords },
        dayReports: { total: totalDayReports },
        monthReports: { total: totalMonthReports },
        workOrders: { total: totalWorkOrders },
      },
      breakdown: { byShelter: sheltersWithStats },
    };
  }

  async getCompanyDashboard(companyId: string, filterShelterId?: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    // Get all shelters belonging to this company
    let shelters = await this.shelterRepo.find({
      where: { companyId, isDeleted: false },
      select: ["id", "name", "code", "isActive"],
    });

    if (filterShelterId) {
      shelters = shelters.filter((shelter) => shelter.id === filterShelterId);
      if (shelters.length === 0) {
        throw new BadRequestException(
          "Shelter not found or does not belong to your company",
        );
      }
    }

    const shelterIds = shelters.map((s) => s.id);

    if (shelterIds.length === 0) {
      return {
        role: "company",
        companyId,
        summary: {
          shelters: { total: 0, active: 0, inactive: 0 },
          employees: { total: 0, active: 0 },
          clients: { total: 0 },
          devices: { total: 0 },
          rooms: {
            total: 0,
            totalBeds: 0,
            occupied: 0,
            available: 0,
            outOfOrder: 0,
          },
          attendance: { total: 0, today: 0, last7Days: 0 },
          checkIns: { total: 0, today: 0 },
          workOrders: { total: 0 },
        },
        breakdown: { byShelter: [] },
      };
    }

    const [
      totalEmployees,
      activeEmployees,
      totalClients,
      totalDevices,
      totalRooms,
      totalAttendance,
      totalWorkOrders,
      todayAttendance,
      recentAttendance,
      totalCheckIns,
      todayCheckIns,
    ] = await Promise.all([
      this.employeeRepo
        .createQueryBuilder("e")
        .where("e.shelterId IN (:...ids)", { ids: shelterIds })
        .andWhere("e.isDeleted = false")
        .getCount(),
      this.employeeRepo
        .createQueryBuilder("e")
        .where("e.shelterId IN (:...ids)", { ids: shelterIds })
        .andWhere("e.isActive = true")
        .andWhere("e.status = 'active'")
        .andWhere("e.isDeleted = false")
        .getCount(),
      this.staffUserRepo
        .createQueryBuilder("u")
        .where("u.shelterId IN (:...ids)", { ids: shelterIds })
        .getCount(),
      this.deviceRepo
        .createQueryBuilder("d")
        .where("d.shelterId IN (:...ids)", { ids: shelterIds })
        .getCount(),
      this.roomRepo
        .createQueryBuilder("r")
        .where("r.deletedAt IS NULL")
        .andWhere("r.shelterId IN (:...ids)", { ids: shelterIds })
        .getCount(),
      this.attendanceRepo
        .createQueryBuilder("a")
        .where("a.shelterId IN (:...ids)", { ids: shelterIds })
        .getCount(),
      this.workOrderRepo
        .createQueryBuilder("w")
        .where("w.shelterId IN (:...ids)", { ids: shelterIds })
        .getCount(),
      this.attendanceRepo
        .createQueryBuilder("a")
        .where("a.shelterId IN (:...ids)", { ids: shelterIds })
        .andWhere("a.createdAt >= :today AND a.createdAt < :tomorrow", {
          today,
          tomorrow,
        })
        .getCount(),
      this.attendanceRepo
        .createQueryBuilder("a")
        .where("a.shelterId IN (:...ids)", { ids: shelterIds })
        .andWhere("a.createdAt >= :ago", { ago: sevenDaysAgo })
        .getCount(),
      this.checkInCheckOutRepo
        .createQueryBuilder("c")
        .where("c.shelterId IN (:...ids)", { ids: shelterIds })
        .andWhere("c.action = 'check-in'")
        .getCount(),
      this.checkInCheckOutRepo
        .createQueryBuilder("c")
        .where("c.shelterId IN (:...ids)", { ids: shelterIds })
        .andWhere("c.action = 'check-in'")
        .andWhere("c.createdAt >= :today AND c.createdAt < :tomorrow", {
          today,
          tomorrow,
        })
        .getCount(),
    ]);

    const [totalBeds, occupiedBeds, outOfOrderBeds] = await Promise.all([
      this.countBeds(shelterIds),
      this.countBeds(shelterIds, "occupied"),
      this.countBeds(shelterIds, "outOfOrder"),
    ]);

    const activeShelters = shelters.filter((s) => s.isActive).length;

    const sheltersWithStats = await Promise.all(
      shelters.map(async (shelter) => {
        const [employees, clients, devices, rooms, attendance] =
          await Promise.all([
            this.employeeRepo.count({
              where: { shelterId: shelter.id, isDeleted: false },
            }),
            this.staffUserRepo.count({ where: { shelterId: shelter.id } }),
            this.deviceRepo.count({ where: { shelterId: shelter.id } }),
            this.roomRepo.count({
              where: { shelterId: shelter.id, deletedAt: IsNull() },
            }),
            this.attendanceRepo.count({ where: { shelterId: shelter.id } }),
          ]);
        return {
          shelterId: shelter.id,
          name: shelter.name,
          code: shelter.code,
          isActive: shelter.isActive,
          employees,
          clients,
          devices,
          rooms,
          attendance,
        };
      }),
    );

    return {
      role: "company",
      companyId,
      summary: {
        shelters: {
          total: shelters.length,
          active: activeShelters,
          inactive: shelters.length - activeShelters,
        },
        employees: { total: totalEmployees, active: activeEmployees },
        clients: { total: totalClients },
        devices: { total: totalDevices },
        rooms: {
          total: totalRooms,
          totalBeds,
          occupied: occupiedBeds,
          available: totalBeds - occupiedBeds - outOfOrderBeds,
          outOfOrder: outOfOrderBeds,
        },
        attendance: {
          total: totalAttendance,
          today: todayAttendance,
          last7Days: recentAttendance,
        },
        checkIns: { total: totalCheckIns, today: todayCheckIns },
        workOrders: { total: totalWorkOrders },
      },
      breakdown: { byShelter: sheltersWithStats },
    };
  }

  async getShelterDashboard(shelterId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const [
      totalEmployees,
      activeEmployees,
      totalClients,
      totalDevices,
      totalRooms,
      totalAttendance,
      totalWorkOrders,
      todayAttendance,
      recentAttendance,
      totalCheckIns,
      todayCheckIns,
    ] = await Promise.all([
      this.employeeRepo.count({ where: { shelterId, isDeleted: false } }),
      this.employeeRepo.count({
        where: {
          shelterId,
          isActive: true,
          status: "active",
          isDeleted: false,
        },
      }),
      this.staffUserRepo.count({ where: { shelterId } }),
      this.deviceRepo.count({ where: { shelterId } }),
      this.roomRepo.count({ where: { shelterId, deletedAt: IsNull() } }),
      this.attendanceRepo.count({ where: { shelterId } }),
      this.workOrderRepo.count({ where: { shelterId } }),
      this.attendanceRepo
        .createQueryBuilder("a")
        .where(
          "a.shelterId = :shelterId AND a.createdAt >= :today AND a.createdAt < :tomorrow",
          { shelterId, today, tomorrow },
        )
        .getCount(),
      this.attendanceRepo
        .createQueryBuilder("a")
        .where("a.shelterId = :shelterId AND a.createdAt >= :ago", {
          shelterId,
          ago: sevenDaysAgo,
        })
        .getCount(),
      this.checkInCheckOutRepo.count({
        where: { shelterId, action: "check-in" },
      }),
      this.checkInCheckOutRepo
        .createQueryBuilder("c")
        .where(
          "c.shelterId = :shelterId AND c.action = 'check-in' AND c.createdAt >= :today AND c.createdAt < :tomorrow",
          { shelterId, today, tomorrow },
        )
        .getCount(),
    ]);

    const [totalBeds, occupiedBeds, outOfOrderBeds] = await Promise.all([
      this.countBeds([shelterId]),
      this.countBeds([shelterId], "occupied"),
      this.countBeds([shelterId], "outOfOrder"),
    ]);

    return {
      role: "shelter",
      shelterId,
      summary: {
        employees: { total: totalEmployees, active: activeEmployees },
        clients: { total: totalClients, active: totalClients },
        devices: { total: totalDevices },
        rooms: {
          total: totalRooms,
          totalBeds,
          occupied: occupiedBeds,
          available: totalBeds - occupiedBeds - outOfOrderBeds,
          outOfOrder: outOfOrderBeds,
        },
        attendance: {
          total: totalAttendance,
          today: todayAttendance,
          last7Days: recentAttendance,
        },
        checkIns: { total: totalCheckIns, today: todayCheckIns },
        workOrders: { total: totalWorkOrders },
      },
    };
  }

  async getEmployeeDashboard(employeeId: string, shelterId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const [
      myClients,
      totalEmployees,
      totalDevices,
      totalRooms,
      totalClients,
      totalAttendance,
      todayAttendance,
      recentClients,
      recentAttendance,
      totalCheckIns,
      todayCheckIns,
    ] = await Promise.all([
      this.staffUserRepo.count({
        where: { createdByEmployeeId: employeeId, shelterId },
      }),
      this.employeeRepo.count({ where: { shelterId, isDeleted: false } }),
      this.deviceRepo.count({ where: { shelterId } }),
      this.roomRepo.count({ where: { shelterId, deletedAt: IsNull() } }),
      this.staffUserRepo.count({ where: { shelterId } }),
      this.attendanceRepo.count({ where: { shelterId } }),
      this.attendanceRepo
        .createQueryBuilder("a")
        .where(
          "a.shelterId = :shelterId AND a.createdAt >= :today AND a.createdAt < :tomorrow",
          { shelterId, today, tomorrow },
        )
        .getCount(),
      this.staffUserRepo
        .createQueryBuilder("u")
        .where(
          "u.createdByEmployeeId = :eid AND u.shelterId = :shelterId AND u.createdAt >= :ago",
          { eid: employeeId, shelterId, ago: sevenDaysAgo },
        )
        .getCount(),
      this.attendanceRepo
        .createQueryBuilder("a")
        .where("a.shelterId = :shelterId AND a.createdAt >= :ago", {
          shelterId,
          ago: sevenDaysAgo,
        })
        .getCount(),
      this.checkInCheckOutRepo.count({
        where: { shelterId, action: "check-in" },
      }),
      this.checkInCheckOutRepo
        .createQueryBuilder("c")
        .where(
          "c.shelterId = :shelterId AND c.action = 'check-in' AND c.createdAt >= :today AND c.createdAt < :tomorrow",
          { shelterId, today, tomorrow },
        )
        .getCount(),
    ]);

    const [totalBeds, occupiedBeds, outOfOrderBeds] = await Promise.all([
      this.countBeds([shelterId]),
      this.countBeds([shelterId], "occupied"),
      this.countBeds([shelterId], "outOfOrder"),
    ]);

    return {
      role: "employee",
      employeeId,
      shelterId,
      summary: {
        employees: { total: totalEmployees },
        myClients: {
          total: myClients,
          active: myClients,
          addedLast7Days: recentClients,
        },
        clients: { total: totalClients, active: totalClients },
        devices: { total: totalDevices },
        rooms: {
          total: totalRooms,
          totalBeds,
          occupied: occupiedBeds,
          available: totalBeds - occupiedBeds - outOfOrderBeds,
          outOfOrder: outOfOrderBeds,
        },
        attendance: {
          total: totalAttendance,
          today: todayAttendance,
          last7Days: recentAttendance,
        },
        checkIns: { total: totalCheckIns, today: todayCheckIns },
      },
    };
  }

  async getOccupancyReport(user: any, query: any) {
    const { role, userId } = user;
    const filterShelterId = query.shelterId;
    const period = query.period || "month";
    const companyId = role === "company" ? userId : undefined;

    let shelterFilter: string;
    let params: string[];

    if (companyId && filterShelterId) {
      shelterFilter = `WHERE r."deletedAt" IS NULL AND r."company_id" = $1 AND r."shelterId" = $2`;
      params = [companyId, filterShelterId];
    } else if (companyId) {
      shelterFilter = `WHERE r."deletedAt" IS NULL AND r."company_id" = $1`;
      params = [companyId];
    } else if (isAdminRole(role) ? filterShelterId : user.shelterId) {
      const targetShelterId = isAdminRole(role)
        ? filterShelterId
        : user.shelterId;
      shelterFilter = `WHERE r."deletedAt" IS NULL AND r."shelterId" = $1`;
      params = [targetShelterId];
    } else {
      shelterFilter = `WHERE r."deletedAt" IS NULL`;
      params = [];
    }

    const r2Where =
      companyId && filterShelterId
        ? `r2."deletedAt" IS NULL AND r2."company_id" = $1 AND r2."shelterId" = $2`
        : companyId
          ? `r2."deletedAt" IS NULL AND r2."company_id" = $1`
          : params.length === 1
            ? `r2."deletedAt" IS NULL AND r2."shelterId" = $1`
            : `r2."deletedAt" IS NULL`;

    const targetShelterId =
      filterShelterId || (!companyId ? user.shelterId : undefined);
    const attendanceScopeSql =
      companyId && filterShelterId
        ? `AND a."company_id" = '${companyId}' AND a."shelterId" = '${filterShelterId}'`
        : companyId
          ? `AND a."company_id" = '${companyId}'`
          : targetShelterId
            ? `AND a."shelterId" = '${targetShelterId}'`
            : "";

    const overallResult = await this.roomRepo.query(
      `SELECT
        (SELECT COALESCE(SUM(jsonb_array_length(r2.beds)), 0) FROM rooms r2 WHERE ${r2Where}) AS "totalCapacity",
        COUNT(*) FILTER (WHERE
          b->>'status' = 'occupied' OR
          ((b->>'status' IS NULL OR b->>'status' = '') AND (b->>'assignedUserId') IS NOT NULL AND (b->>'assignedUserId') != '')
        ) AS occupied,
        COUNT(*) FILTER (WHERE b->>'status' = 'out of order') AS "outOfOrder",
        COUNT(*) FILTER (WHERE
          b->>'status' = 'vacant' OR
          ((b->>'status' IS NULL OR b->>'status' = '') AND ((b->>'assignedUserId') IS NULL OR (b->>'assignedUserId') = ''))
        ) AS vacant
      FROM rooms r
      CROSS JOIN LATERAL jsonb_array_elements(r.beds) AS b
      ${shelterFilter}`,
      params,
    );

    const stats = {
      totalCapacity: parseInt(overallResult[0]?.totalCapacity, 10) || 0,
      occupied: parseInt(overallResult[0]?.occupied, 10) || 0,
      outOfOrder: parseInt(overallResult[0]?.outOfOrder, 10) || 0,
      vacant: parseInt(overallResult[0]?.vacant, 10) || 0,
    };
    const occupancyRate =
      stats.totalCapacity > 0
        ? Math.round((stats.occupied / stats.totalCapacity) * 100)
        : 0;

    const shelterBreakdownResult = await this.roomRepo.query(
      `SELECT r."shelterId", s.name, s.code,
        COUNT(*) AS "totalCapacity",
        COUNT(*) FILTER (WHERE
          b->>'status' = 'occupied' OR
          ((b->>'status' IS NULL OR b->>'status' = '') AND (b->>'assignedUserId') IS NOT NULL AND (b->>'assignedUserId') != '')
        ) AS occupied,
        COUNT(*) FILTER (WHERE b->>'status' = 'out of order') AS "outOfOrder"
      FROM rooms r
      LEFT JOIN shelters s ON s.id = r."shelterId"::uuid
      CROSS JOIN LATERAL jsonb_array_elements(r.beds) AS b
      ${shelterFilter}
      GROUP BY r."shelterId", s.name, s.code
      ORDER BY s.name`,
      params,
    );

    const shelterBreakdown = shelterBreakdownResult.map((row: any) => {
      const total = parseInt(row.totalCapacity, 10) || 0,
        occ = parseInt(row.occupied, 10) || 0,
        oor = parseInt(row.outOfOrder, 10) || 0;
      return {
        shelterId: row.shelterId,
        name: row.name,
        code: row.code,
        totalCapacity: total,
        occupied: occ,
        outOfOrder: oor,
        available: total - occ - oor,
        occupancyRate: total > 0 ? Math.round((occ / total) * 100) : 0,
      };
    });

    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const currentMonthIndex = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    // Real trend: unique clients checked in per month (inout=0) over last 6 months
    const trendPoints = Array.from({ length: 6 }, (_, i) => {
      let monthIdx = currentMonthIndex - (5 - i);
      let year = currentYear;
      if (monthIdx < 0) {
        monthIdx += 12;
        year -= 1;
      }
      return { monthIdx, year, month: months[monthIdx] };
    });

    const trendData = await Promise.all(
      trendPoints.map(async ({ monthIdx, year, month }) => {
        const start = new Date(year, monthIdx, 1);
        const end = new Date(year, monthIdx + 1, 1);
        const result = await this.attendanceRepo.query(
          `SELECT COUNT(DISTINCT a."enrollId") AS checked_in
         FROM attendance a
         WHERE a.inout = 0 AND a."createdAt" >= $1 AND a."createdAt" < $2 ${attendanceScopeSql}`,
          [start, end],
        );
        const checkedIn = parseInt(result[0]?.checked_in, 10) || 0;
        const rate =
          stats.totalCapacity > 0
            ? Math.min(100, Math.round((checkedIn / stats.totalCapacity) * 100))
            : 0;
        return { month, occupancyRate: rate, checkedIn };
      }),
    );

    // byRoom breakdown
    const roomRows = await this.roomRepo.query(
      `SELECT r.id, r."roomNumber", r.floor, r."shelterId", s.name AS "shelterName",
        jsonb_array_length(r.beds) AS "totalBeds",
        COUNT(*) FILTER (WHERE b->>'status' = 'occupied' OR ((b->>'status' IS NULL OR b->>'status' = '') AND (b->>'assignedUserId') IS NOT NULL AND (b->>'assignedUserId') != '')) AS "occupiedBeds",
        COUNT(*) FILTER (WHERE b->>'status' = 'out of order') AS "outOfOrderBeds",
        COUNT(*) FILTER (WHERE b->>'status' = 'vacant' OR ((b->>'status' IS NULL OR b->>'status' = '') AND ((b->>'assignedUserId') IS NULL OR (b->>'assignedUserId') = ''))) AS "vacantBeds",
        jsonb_agg(jsonb_build_object('bedNumber', b->>'bedNumber', 'status', COALESCE(b->>'status', CASE WHEN (b->>'assignedUserId') IS NOT NULL AND (b->>'assignedUserId') != '' THEN 'occupied' ELSE 'vacant' END))) AS beds
      FROM rooms r
      LEFT JOIN shelters s ON s.id = r."shelterId"::uuid
      CROSS JOIN LATERAL jsonb_array_elements(r.beds) AS b
      ${shelterFilter}
      GROUP BY r.id, r."roomNumber", r.floor, r."shelterId", s.name
      ORDER BY r."roomNumber"`,
      params,
    );

    const byRoom = roomRows.map((row: any) => ({
      _id: row.id,
      roomNumber: row.roomNumber,
      floor: row.floor,
      shelterId: row.shelterId,
      shelterName: row.shelterName,
      totalBeds: parseInt(row.totalBeds, 10) || 0,
      occupiedBeds: parseInt(row.occupiedBeds, 10) || 0,
      outOfOrderBeds: parseInt(row.outOfOrderBeds, 10) || 0,
      vacantBeds: parseInt(row.vacantBeds, 10) || 0,
      beds: row.beds || [],
    }));

    return {
      period,
      stats: {
        totalCapacity: stats.totalCapacity,
        currentlyOccupied: stats.occupied,
        availableBeds: stats.totalCapacity - stats.occupied - stats.outOfOrder,
        outOfOrderBeds: stats.outOfOrder,
        vacantBeds: stats.vacant,
        occupancyRate,
      },
      breakdown: { byShelter: shelterBreakdown, byRoom },
      trend: trendData,
    };
  }

  async getClientsReport(
    period: string = "month",
    scope: CompanyListScope = {},
  ) {
    const now = new Date(),
      periodStart = new Date();
    switch (period) {
      case "week":
        periodStart.setDate(now.getDate() - 7);
        break;
      case "quarter":
        periodStart.setMonth(now.getMonth() - 3);
        break;
      case "year":
        periodStart.setFullYear(now.getFullYear() - 1);
        break;
      default:
        periodStart.setMonth(now.getMonth() - 1);
    }

    const countQb = this.staffUserRepo.createQueryBuilder("u");
    if (scope.companyId && scope.shelterId) {
      countQb.andWhere("u.companyId = :companyId", {
        companyId: scope.companyId,
      });
      countQb.andWhere("u.shelterId = :shelterId", {
        shelterId: scope.shelterId,
      });
    } else if (scope.companyId) {
      countQb.andWhere("u.companyId = :companyId", {
        companyId: scope.companyId,
      });
    } else if (scope.shelterId) {
      countQb.andWhere("u.shelterId = :shelterId", {
        shelterId: scope.shelterId,
      });
    }

    const periodQb = countQb
      .clone()
      .andWhere("u.createdAt >= :p", { p: periodStart });
    const [totalClients, clientsThisPeriod] = await Promise.all([
      countQb.getCount(),
      periodQb.getCount(),
    ]);

    let attendanceWhere = "";
    const attendanceParams: string[] = [];
    if (scope.companyId && scope.shelterId) {
      attendanceWhere = `WHERE "company_id" = $1 AND "shelterId" = $2`;
      attendanceParams.push(scope.companyId, scope.shelterId);
    } else if (scope.companyId) {
      attendanceWhere = `WHERE "company_id" = $1`;
      attendanceParams.push(scope.companyId);
    } else if (scope.shelterId) {
      attendanceWhere = `WHERE "shelterId" = $1`;
      attendanceParams.push(scope.shelterId);
    }

    const checkedInResult = await this.attendanceRepo.query(
      `SELECT COUNT(*) as total FROM (
        SELECT DISTINCT ON ("enrollId") "enrollId", inout FROM attendance
        ${attendanceWhere}
        ORDER BY "enrollId", "arriveTimeStr" DESC
      ) sub WHERE inout = 0`,
      attendanceParams,
    );
    const currentlyCheckedIn = parseInt(checkedInResult[0]?.total, 10) || 0;

    const qb = this.attendanceRepo.createQueryBuilder("a");
    if (scope.companyId && scope.shelterId) {
      qb.where("a.companyId = :companyId AND a.shelterId = :shelterId", {
        companyId: scope.companyId,
        shelterId: scope.shelterId,
      });
    } else if (scope.companyId) {
      qb.where("a.companyId = :companyId", { companyId: scope.companyId });
    } else if (scope.shelterId) {
      qb.where("a.shelterId = :shelterId", { shelterId: scope.shelterId });
    }
    const [checkInsThisPeriod, checkOutsThisPeriod] = await Promise.all([
      qb
        .clone()
        .andWhere("a.inout = 0 AND a.createdAt >= :p", { p: periodStart })
        .getCount(),
      qb
        .clone()
        .andWhere("a.inout = 1 AND a.createdAt >= :p", { p: periodStart })
        .getCount(),
    ]);

    const checkoutParams = [periodStart, ...attendanceParams];
    const checkoutExtra =
      scope.companyId && scope.shelterId
        ? 'AND "company_id" = $2 AND "shelterId" = $3'
        : scope.companyId
          ? 'AND "company_id" = $2'
          : scope.shelterId
            ? 'AND "shelterId" = $2'
            : "";
    const uniqueCheckedOutResult = await this.attendanceRepo.query(
      `SELECT COUNT(DISTINCT "enrollId") as total FROM attendance WHERE inout = 1 AND "createdAt" >= $1 ${checkoutExtra}`,
      checkoutParams,
    );
    const uniqueCheckedOutCount =
      parseInt(uniqueCheckedOutResult[0]?.total, 10) || 0;
    const pendingClients = Math.max(
      0,
      totalClients - currentlyCheckedIn - uniqueCheckedOutCount,
    );

    let shelterName =
      scope.companyId && !scope.shelterId
        ? "All Company Shelters"
        : "All Shelters";
    if (scope.shelterId) {
      const shelter = await this.shelterRepo.findOne({
        where: { id: scope.shelterId },
      });
      shelterName = shelter?.name || "Unknown Shelter";
    }

    return {
      period,
      shelterId: scope.shelterId || null,
      shelterName,
      stats: {
        totalClients,
        totalClientsChange: clientsThisPeriod,
        currentlyCheckedIn,
        checkedInChange: checkInsThisPeriod,
        checkedOutThisPeriod: uniqueCheckedOutCount,
        checkedOutChange: checkOutsThisPeriod,
      },
      distribution: {
        checkedIn: {
          count: currentlyCheckedIn,
          percent:
            totalClients > 0
              ? Math.round((currentlyCheckedIn / totalClients) * 100)
              : 0,
        },
        checkedOut: {
          count: uniqueCheckedOutCount,
          percent:
            totalClients > 0
              ? Math.round((uniqueCheckedOutCount / totalClients) * 100)
              : 0,
        },
        pending: {
          count: pendingClients,
          percent:
            totalClients > 0
              ? Math.round((pendingClients / totalClients) * 100)
              : 0,
        },
      },
    };
  }
}
