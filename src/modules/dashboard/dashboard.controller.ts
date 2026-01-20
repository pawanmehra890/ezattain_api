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
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId;

    if (!userRole) {
      throw new BadRequestException('User role not found in token');
    }

    // Admin dashboard
    if (userRole === 'admin') {
      return this.dashboardService.getAdminDashboard();
    }

    // Shelter dashboard
    if (userRole === 'shelter') {
      if (!shelterId) {
        throw new BadRequestException('Shelter ID not found in token');
      }
      return this.dashboardService.getShelterDashboard(shelterId);
    }

    // Employee dashboard
    if (userRole === 'staff') {
      if (!employeeId || !shelterId) {
        throw new BadRequestException('Employee ID or Shelter ID not found in token');
      }
      return this.dashboardService.getEmployeeDashboard(employeeId, shelterId);
    }

    throw new BadRequestException('Invalid user role');
  }

  @Get('occupancy')
  @HttpCode(HttpStatus.OK)
  async getOccupancyReport(@Request() req: any, @Query() query: any) {
    // Pass entire query object to support filtering by shelterId
    return this.dashboardService.getOccupancyReport(req.user, query);
  }
}


