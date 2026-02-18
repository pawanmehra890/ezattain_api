import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  Logger,
  Request,
  BadRequestException,
} from '@nestjs/common';
import { FacilitiesService } from './facilities.service';
import { CreateFacilityDto } from './dto/create-facility.dto';
import { UpdateFacilityCredentialsDto } from './dto/update-facility-credentials.dto';
import { UpdateFacilityProfileDto } from './dto/update-facility-profile.dto';

@Controller('facilities')
export class FacilitiesController {
  private readonly logger = new Logger(FacilitiesController.name);

  constructor(private readonly facilitiesService: FacilitiesService) { }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createFacilityDto: CreateFacilityDto) {
    try {
      this.logger.log(`[POST /api/facilities] Received request: ${JSON.stringify(createFacilityDto)}`);
      const result = await this.facilitiesService.create(createFacilityDto);
      this.logger.log(`[POST /api/facilities] Success: ${JSON.stringify(result)}`);
      return result;
    } catch (error) {
      this.logger.error(`[POST /api/facilities] Controller error: ${error.message}`, error.stack);
      this.logger.error(`[POST /api/facilities] Error details: ${JSON.stringify({
        name: error.name,
        message: error.message,
        statusCode: error.statusCode,
        stack: error.stack,
      })}`);
      throw error;
    }
  }

  @Get()
  async findAll(@Request() req: any) {
    const userRole = req.user?.role;
    const facilityId = req.user?.facilityId;

    // If admin token, return all facilities
    if (userRole === 'admin') {
      return this.facilitiesService.findAll();
    }

    // If facility token, return only that facility's data
    if (userRole === 'facility') {
      if (!facilityId) {
        throw new BadRequestException('Facility ID not found in token');
      }
      const facility = await this.facilitiesService.findOne(facilityId);
      // Return as array to match the format of findAll
      return facility ? [facility] : [];
    }

    // If staff/employee token, return only the facility connected to that employee
    if (userRole === 'staff') {
      if (!facilityId) {
        throw new BadRequestException('Facility ID not found in token');
      }
      const facility = await this.facilitiesService.findOne(facilityId);
      // Return as array to match the format of findAll
      return facility ? [facility] : [];
    }

    // For other roles or no role, return empty array
    return [];
  }

  // Get facility data (facility only - using token)
  @Get('me')
  @HttpCode(HttpStatus.OK)
  async getFacilityData(@Request() req: any) {
    const userRole = req.user?.role;
    const userEmail = req.user?.email;

    if (userRole !== 'facility') {
      throw new BadRequestException('Only facility users can access this endpoint');
    }

    if (!userEmail) {
      throw new BadRequestException('Email not found in token');
    }

    return this.facilitiesService.getFacilityData(userEmail);
  }

  // Update facility profile (facility only - using token)
  @Patch('me')
  @HttpCode(HttpStatus.OK)
  async updateFacilityProfile(@Request() req: any, @Body() updateProfileDto: UpdateFacilityProfileDto) {
    const userRole = req.user?.role;
    const userEmail = req.user?.email;

    if (userRole !== 'facility') {
      throw new BadRequestException('Only facility users can update their profile');
    }

    if (!userEmail) {
      throw new BadRequestException('Email not found in token');
    }

    return this.facilitiesService.updateFacilityProfile(userEmail, updateProfileDto);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.facilitiesService.findOne(id);
  }

  @Get('code/:code')
  async findByCode(@Param('code') code: string) {
    return this.facilitiesService.findByCode(code);
  }

  @Put(':id/credentials')
  @HttpCode(HttpStatus.OK)
  async updateCredentials(
    @Param('id') id: string,
    @Body() updateCredentialsDto: UpdateFacilityCredentialsDto,
  ) {
    return this.facilitiesService.updateCredentials(id, updateCredentialsDto);
  }

  // Soft delete facility (sets isActive to false)
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async softDelete(@Param('id') id: string) {
    return this.facilitiesService.softDelete(id);
  }
}

