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
import { SheltersService } from './shelters.service';
import { CreateShelterDto } from './dto/create-shelter.dto';
import { UpdateShelterCredentialsDto } from './dto/update-shelter-credentials.dto';
import { UpdateShelterProfileDto } from './dto/update-shelter-profile.dto';

@Controller('shelters')
export class SheltersController {
  private readonly logger = new Logger(SheltersController.name);

  constructor(private readonly sheltersService: SheltersService) { }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createShelterDto: CreateShelterDto) {
    try {
      this.logger.log(`[POST /api/shelters] Received request: ${JSON.stringify(createShelterDto)}`);
      const result = await this.sheltersService.create(createShelterDto);
      this.logger.log(`[POST /api/shelters] Success: ${JSON.stringify(result)}`);
      return result;
    } catch (error) {
      this.logger.error(`[POST /api/shelters] Controller error: ${error.message}`, error.stack);
      this.logger.error(`[POST /api/shelters] Error details: ${JSON.stringify({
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
    const shelterId = req.user?.shelterId;

    // If admin token, return all shelters
    if (userRole === 'admin') {
      return this.sheltersService.findAll();
    }

    // If shelter token, return only that shelter's data
    if (userRole === 'shelter') {
      if (!shelterId) {
        throw new BadRequestException('Shelter ID not found in token');
      }
      const shelter = await this.sheltersService.findOne(shelterId);
      // Return as array to match the format of findAll
      return shelter ? [shelter] : [];
    }

    // If staff/employee token, return only the shelter connected to that employee
    if (userRole === 'staff') {
      if (!shelterId) {
        throw new BadRequestException('Shelter ID not found in token');
      }
      const shelter = await this.sheltersService.findOne(shelterId);
      // Return as array to match the format of findAll
      return shelter ? [shelter] : [];
    }

    // For other roles or no role, return empty array
    return [];
  }

  // Get shelter data (shelter only - using token)
  @Get('me')
  @HttpCode(HttpStatus.OK)
  async getShelterData(@Request() req: any) {
    const userRole = req.user?.role;
    const userEmail = req.user?.email;

    if (userRole !== 'shelter') {
      throw new BadRequestException('Only shelter users can access this endpoint');
    }

    if (!userEmail) {
      throw new BadRequestException('Email not found in token');
    }

    return this.sheltersService.getShelterData(userEmail);
  }

  // Update shelter profile (shelter only - using token)
  @Patch('me')
  @HttpCode(HttpStatus.OK)
  async updateShelterProfile(@Request() req: any, @Body() updateProfileDto: UpdateShelterProfileDto) {
    const userRole = req.user?.role;
    const userEmail = req.user?.email;

    if (userRole !== 'shelter') {
      throw new BadRequestException('Only shelter users can update their profile');
    }

    if (!userEmail) {
      throw new BadRequestException('Email not found in token');
    }

    return this.sheltersService.updateShelterProfile(userEmail, updateProfileDto);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.sheltersService.findOne(id);
  }

  @Get('code/:code')
  async findByCode(@Param('code') code: string) {
    return this.sheltersService.findByCode(code);
  }

  @Put(':id/credentials')
  @HttpCode(HttpStatus.OK)
  async updateCredentials(
    @Param('id') id: string,
    @Body() updateCredentialsDto: UpdateShelterCredentialsDto,
  ) {
    return this.sheltersService.updateCredentials(id, updateCredentialsDto);
  }

  // Soft delete shelter (sets isActive to false)
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async softDelete(@Param('id') id: string) {
    return this.sheltersService.softDelete(id);
  }
}

