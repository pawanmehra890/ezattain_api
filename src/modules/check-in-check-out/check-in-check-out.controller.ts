import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { CheckInCheckOutService } from './check-in-check-out.service';
import { CheckInDto } from './dto/check-in.dto';
import { CheckOutDto } from './dto/check-out.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';

@Controller('check-in-check-out')
export class CheckInCheckOutController {
  constructor(private readonly checkInCheckOutService: CheckInCheckOutService) {}

  // Get all beds by room number
  @Get('rooms/:roomNumber/beds')
  @HttpCode(HttpStatus.OK)
  async getBedsByRoomNumber(@Param('roomNumber') roomNumber: string) {
    return this.checkInCheckOutService.getBedsByRoomNumber(roomNumber);
  }

  // Get user details by bed (when bed is selected)
  @Get('rooms/:roomNumber/beds/:bedNumber/user')
  @HttpCode(HttpStatus.OK)
  async getUserDetailsByBed(
    @Param('roomNumber') roomNumber: string,
    @Param('bedNumber') bedNumber: string,
  ) {
    return this.checkInCheckOutService.getUserDetailsByBed(roomNumber, bedNumber);
  }

  // Check-in API
  @Post('check-in')
  @HttpCode(HttpStatus.OK)
  async checkIn(@Body() checkInDto: CheckInDto) {
    try {
      return await this.checkInCheckOutService.checkIn(checkInDto);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  // Check-out API
  @Post('check-out')
  @HttpCode(HttpStatus.OK)
  async checkOut(@Body() checkOutDto: CheckOutDto) {
    try {
      return await this.checkInCheckOutService.checkOut(checkOutDto);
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

