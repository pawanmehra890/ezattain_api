import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { CheckInCheckOutService } from './check-in-check-out.service';
import { CheckInDto } from './dto/check-in.dto';
import { CheckOutDto } from './dto/check-out.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';

@Controller('check-in-check-out')
export class CheckInCheckOutController {
  constructor(private readonly checkInCheckOutService: CheckInCheckOutService) { }

  // Get all beds by room number
  @Get('rooms/:roomNumber/beds')
  @HttpCode(HttpStatus.OK)
  async getBedsByRoomNumber(
    @Param('roomNumber') roomNumber: string,
    @Request() req: any,
    @Query('shelterId') shelterIdParam?: string,
  ) {
    // Admin users have no shelterId in JWT — allow passing it as a query param
    const shelterId = req.user?.shelterId || shelterIdParam;
    return this.checkInCheckOutService.getBedsByRoomNumber(roomNumber, shelterId);
  }

  // Get user details by bed (when bed is selected)
  @Get('rooms/:roomNumber/beds/:bedNumber/user')
  @HttpCode(HttpStatus.OK)
  async getUserDetailsByBed(
    @Param('roomNumber') roomNumber: string,
    @Param('bedNumber') bedNumber: string,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    return this.checkInCheckOutService.getUserDetailsByBed(roomNumber, bedNumber, shelterId);
  }

  // Check-in API
  @Post('check-in')
  @HttpCode(HttpStatus.OK)
  async checkIn(@Body() checkInDto: CheckInDto, @Request() req: any) {
    try {
      return await this.checkInCheckOutService.checkIn(checkInDto, req.user);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  // Check-out API
  @Post('check-out')
  @HttpCode(HttpStatus.OK)
  async checkOut(@Body() checkOutDto: CheckOutDto, @Request() req: any) {
    try {
      return await this.checkInCheckOutService.checkOut(checkOutDto, req.user);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  // Get all check-in/check-out history
  @Get('history')
  @HttpCode(HttpStatus.OK)
  async getAllCheckInCheckOutHistory() {
    return this.checkInCheckOutService.getAllCheckInCheckOutHistory();
  }
}

