import {
  Controller,
  Get,
  Request,
  Query,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) { }

  @Get()
  @HttpCode(HttpStatus.OK)
  async getDashboard(@Request() req: any) {
    const userRole = req.user?.role;
    const facilityId = req.user?.facilityId;
    const employeeId = req.user?.employeeId;

    if (!userRole) {
      throw new BadRequestException('User role not found in token');
    }

    // Admin dashboard
    if (userRole === 'admin') {
      return this.dashboardService.getAdminDashboard();
    }

    // Facility dashboard
    if (userRole === 'facility') {
      if (!facilityId) {
        throw new BadRequestException('Facility ID not found in token');
      }
      return this.dashboardService.getFacilityDashboard(facilityId);
    }

    // Employee dashboard
    if (userRole === 'staff') {
      if (!employeeId || !facilityId) {
        throw new BadRequestException('Employee ID or Facility ID not found in token');
      }
      return this.dashboardService.getEmployeeDashboard(employeeId, facilityId);
    }

    throw new BadRequestException('Invalid user role');
  }

  @Get('occupancy')
  @HttpCode(HttpStatus.OK)
  async getOccupancyReport(@Request() req: any, @Query() query: any) {
    // Pass entire query object to support filtering by facilityId
    return this.dashboardService.getOccupancyReport(req.user, query);
  }

  @Get('clients-report')
  @HttpCode(HttpStatus.OK)
  async getClientsReport(
    @Request() req: any,
    @Query('period') period?: string, // week, month, quarter, year
    @Query('facilityId') facilityId?: string,
  ) {
    const userRole = req.user?.role;
    const userFacilityId = req.user?.facilityId;

    let filterFacilityId: string | undefined;

    if (userRole === 'admin') {
      // Admin can filter by any facility or see all
      filterFacilityId = facilityId;
    } else {
      // Facility/Staff - always use their own facilityId from token
      filterFacilityId = userFacilityId;
    }

    return this.dashboardService.getClientsReport(period || 'month', filterFacilityId);
  }
}


