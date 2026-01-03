import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';
import { Employee, EmployeeDocument } from '../employees/entities/employee.entity';
import { Client, ClientDocument } from '../clients/entities/client.entity';
import { Device, DeviceDocument } from '../devices/entities/device.entity';
import { Room, RoomDocument } from '../rooms/entities/room.entity';
import { Attendance, AttendanceDocument } from '../attendance/entities/attendance.entity';
import { CheckInCheckOut, CheckInCheckOutDocument } from '../check-in-check-out/entities/check-in-check-out.entity';
import { StaffUser, StaffUserDocument } from '../users/entities/user.entity';
import { Department, DepartmentDocument } from '../departments/entities/department.entity';
import { LeaveRecord, LeaveRecordDocument } from '../leave-records/entities/leave-record.entity';
import { DayReport, DayReportDocument } from '../day-reports/entities/day-report.entity';
import { MonthReport, MonthReportDocument } from '../month-reports/entities/month-report.entity';

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
    @InjectModel(Employee.name) private employeeModel: Model<EmployeeDocument>,
    @InjectModel(Client.name) private clientModel: Model<ClientDocument>,
    @InjectModel(Device.name) private deviceModel: Model<DeviceDocument>,
    @InjectModel(Room.name) private roomModel: Model<RoomDocument>,
    @InjectModel(Attendance.name) private attendanceModel: Model<AttendanceDocument>,
    @InjectModel(CheckInCheckOut.name) private checkInCheckOutModel: Model<CheckInCheckOutDocument>,
    @InjectModel(StaffUser.name) private staffUserModel: Model<StaffUserDocument>,
    @InjectModel(Department.name) private departmentModel: Model<DepartmentDocument>,
    @InjectModel(LeaveRecord.name) private leaveRecordModel: Model<LeaveRecordDocument>,
    @InjectModel(DayReport.name) private dayReportModel: Model<DayReportDocument>,
    @InjectModel(MonthReport.name) private monthReportModel: Model<MonthReportDocument>,
  ) {}

  // Admin Dashboard - Overall statistics
  async getAdminDashboard() {
    // Get all counts without filters first
    // Note: totalClients now comes from staff_users collection
    const [
      totalShelters,
      totalEmployees,
      totalClients, // From staff_users collection
      totalDevices,
      totalRooms,
      totalBeds,
      totalAttendance,
      totalCheckIns,
      totalUsers,
      totalDepartments,
      totalLeaveRecords,
      totalDayReports,
      totalMonthReports,
      activeShelters,
      activeEmployees,
      activeClients, // From staff_users collection (all are considered active)
      occupiedBeds,
    ] = await Promise.all([
      this.shelterModel.countDocuments().exec(),
      this.employeeModel.countDocuments().exec(),
      this.staffUserModel.countDocuments().exec(), // Clients count from staff_users
      this.deviceModel.countDocuments().exec(),
      this.roomModel.countDocuments().exec(),
      this.roomModel.aggregate([
        { $unwind: '$beds' },
        { $count: 'total' },
      ]).exec(),
      this.attendanceModel.countDocuments().exec(),
      this.checkInCheckOutModel.countDocuments({ action: 'check-in' }).exec(),
      this.staffUserModel.countDocuments().exec(), // Total users (same as clients)
      this.departmentModel.countDocuments().exec(),
      this.leaveRecordModel.countDocuments().exec(),
      this.dayReportModel.countDocuments().exec(),
      this.monthReportModel.countDocuments().exec(),
      this.shelterModel.countDocuments({ isActive: true }).exec(),
      this.employeeModel.countDocuments({ isActive: true, status: 'active' }).exec(),
      this.staffUserModel.countDocuments().exec(), // Active clients from staff_users (all are active)
      this.roomModel.aggregate([
        { $unwind: '$beds' },
        { $match: { 'beds.assignedUserId': { $exists: true, $ne: null } } },
        { $count: 'total' },
      ]).exec(),
    ]);

    // Get recent activity (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const recentAttendance = await this.attendanceModel.countDocuments({
      createdAt: { $gte: sevenDaysAgo },
    }).exec();

    const recentCheckIns = await this.checkInCheckOutModel.countDocuments({
      action: 'check-in',
      attendanceTime: { $gte: sevenDaysAgo },
    }).exec();

    // Get today's statistics
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const todayAttendance = await this.attendanceModel.countDocuments({
      createdAt: { $gte: today, $lt: tomorrow },
    }).exec();

    const todayCheckIns = await this.checkInCheckOutModel.countDocuments({
      action: 'check-in',
      attendanceTime: { $gte: today, $lt: tomorrow },
    }).exec();

    // Get breakdown by shelter
    const sheltersBreakdown = await this.shelterModel.find({}).select('name code isActive').lean().exec();
    const sheltersWithStats = await Promise.all(
      sheltersBreakdown.map(async (shelter) => {
        const shelterId = new Types.ObjectId(shelter._id);
        const shelterIdString = shelterId.toString();
        const [employees, clients, devices, rooms, attendance] = await Promise.all([
          this.employeeModel.countDocuments({ shelterId }).exec(),
          this.staffUserModel.countDocuments({ shelterId: shelterIdString }).exec(), // Clients from staff_users
          this.deviceModel.countDocuments({ shelterId }).exec(),
          this.roomModel.countDocuments({ shelterId }).exec(),
          this.attendanceModel.countDocuments({ shelterId }).exec(),
        ]);
        return {
          shelterId: shelter._id,
          name: shelter.name,
          code: shelter.code,
          isActive: shelter.isActive,
          employees,
          clients,
          devices,
          rooms,
          attendance,
        };
      })
    );

    // Get available beds
    const availableBeds = (totalBeds[0]?.total || 0) - (occupiedBeds[0]?.total || 0);

    return {
      role: 'admin',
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
        clients: {
          total: totalClients,
          active: activeClients,
          inactive: totalClients - activeClients,
        },
        users: {
          total: totalUsers, // Synced users from external API
        },
        devices: {
          total: totalDevices,
        },
        rooms: {
          total: totalRooms,
          totalBeds: totalBeds[0]?.total || 0,
          occupied: occupiedBeds[0]?.total || 0,
          available: availableBeds,
        },
        departments: {
          total: totalDepartments,
        },
        attendance: {
          total: totalAttendance,
          today: todayAttendance,
          last7Days: recentAttendance,
        },
        checkIns: {
          total: totalCheckIns,
          today: todayCheckIns,
          last7Days: recentCheckIns,
        },
        leaveRecords: {
          total: totalLeaveRecords,
        },
        dayReports: {
          total: totalDayReports,
        },
        monthReports: {
          total: totalMonthReports,
        },
      },
      breakdown: {
        byShelter: sheltersWithStats,
      },
    };
  }

  // Shelter Dashboard - Statistics for a specific shelter
  async getShelterDashboard(shelterId: string) {
    const shelterObjectId = new Types.ObjectId(shelterId);
    const shelterIdString = shelterId; // For staff_users which uses string
    
    const [
      totalEmployees,
      totalClients, // From staff_users collection
      totalDevices,
      totalRooms,
      totalBeds,
      totalAttendance,
      totalCheckIns,
      activeEmployees,
      activeClients, // From staff_users collection (all are considered active)
      occupiedBeds,
    ] = await Promise.all([
      this.employeeModel.countDocuments({ shelterId: shelterObjectId }).exec(),
      this.staffUserModel.countDocuments({ shelterId: shelterIdString }).exec(), // Clients from staff_users
      this.deviceModel.countDocuments({ shelterId: shelterObjectId }).exec(),
      this.roomModel.countDocuments({ shelterId: shelterObjectId }).exec(),
      this.roomModel.aggregate([
        { $match: { shelterId: shelterObjectId } },
        { $unwind: '$beds' },
        { $count: 'total' },
      ]).exec(),
      this.attendanceModel.countDocuments({ shelterId: shelterObjectId }).exec(),
      this.checkInCheckOutModel.countDocuments({ shelterId: shelterObjectId, action: 'check-in' }).exec(),
      this.employeeModel.countDocuments({ shelterId: shelterObjectId, isActive: true, status: 'active' }).exec(),
      this.staffUserModel.countDocuments({ shelterId: shelterIdString }).exec(), // Active clients from staff_users (all are active)
      this.roomModel.aggregate([
        { $match: { shelterId: shelterObjectId } },
        { $unwind: '$beds' },
        { $match: { 'beds.assignedUserId': { $exists: true, $ne: null } } },
        { $count: 'total' },
      ]).exec(),
    ]);

    // Get recent activity (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const recentAttendance = await this.attendanceModel.countDocuments({
      shelterId: shelterObjectId,
      createdAt: { $gte: sevenDaysAgo },
    }).exec();

    const recentCheckIns = await this.checkInCheckOutModel.countDocuments({
      shelterId: shelterObjectId,
      action: 'check-in',
      attendanceTime: { $gte: sevenDaysAgo },
    }).exec();

    // Get today's statistics
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const todayAttendance = await this.attendanceModel.countDocuments({
      shelterId: shelterObjectId,
      createdAt: { $gte: today, $lt: tomorrow },
    }).exec();

    const todayCheckIns = await this.checkInCheckOutModel.countDocuments({
      shelterId: shelterObjectId,
      action: 'check-in',
      attendanceTime: { $gte: today, $lt: tomorrow },
    }).exec();

    // Get available beds
    const availableBeds = (totalBeds[0]?.total || 0) - (occupiedBeds[0]?.total || 0);

    return {
      role: 'shelter',
      shelterId,
      summary: {
        employees: {
          total: totalEmployees,
          active: activeEmployees,
        },
        clients: {
          total: totalClients,
          active: activeClients,
        },
        devices: {
          total: totalDevices,
        },
        rooms: {
          total: totalRooms,
          totalBeds: totalBeds[0]?.total || 0,
          occupied: occupiedBeds[0]?.total || 0,
          available: availableBeds,
        },
        attendance: {
          total: totalAttendance,
          today: todayAttendance,
          last7Days: recentAttendance,
        },
        checkIns: {
          total: totalCheckIns,
          today: todayCheckIns,
          last7Days: recentCheckIns,
        },
      },
    };
  }

  // Employee Dashboard - Statistics for a specific employee
  async getEmployeeDashboard(employeeId: string, shelterId: string) {
    const employeeObjectId = new Types.ObjectId(employeeId);
    const shelterObjectId = new Types.ObjectId(shelterId);
    
    const [
      myClients,
      myActiveClients,
      myAttendance,
      myCheckIns,
    ] = await Promise.all([
      this.clientModel.countDocuments({ createdByEmployeeId: employeeObjectId, shelterId: shelterObjectId }).exec(),
      this.clientModel.countDocuments({ 
        createdByEmployeeId: employeeObjectId, 
        shelterId: shelterObjectId, 
        isActive: true, 
        status: 'active' 
      }).exec(),
      this.attendanceModel.countDocuments({ shelterId: shelterObjectId }).exec(), // All attendance in shelter
      this.checkInCheckOutModel.countDocuments({ shelterId: shelterObjectId, action: 'check-in' }).exec(), // All check-ins in shelter
    ]);

    // Get recent activity (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const recentClients = await this.clientModel.countDocuments({
      createdByEmployeeId: employeeObjectId,
      shelterId: shelterObjectId,
      createdAt: { $gte: sevenDaysAgo },
    }).exec();

    const recentAttendance = await this.attendanceModel.countDocuments({
      shelterId: shelterObjectId,
      createdAt: { $gte: sevenDaysAgo },
    }).exec();

    // Get today's statistics
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const todayAttendance = await this.attendanceModel.countDocuments({
      shelterId: shelterObjectId,
      createdAt: { $gte: today, $lt: tomorrow },
    }).exec();

    return {
      role: 'employee',
      employeeId,
      shelterId,
      summary: {
        myClients: {
          total: myClients,
          active: myActiveClients,
          addedLast7Days: recentClients,
        },
        attendance: {
          total: myAttendance,
          today: todayAttendance,
          last7Days: recentAttendance,
        },
        checkIns: {
          total: myCheckIns,
        },
      },
    };
  }
}

