import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { SheltersService } from './shelters.service';
import { CreateShelterDto } from './dto/create-shelter.dto';
import { UpdateShelterCredentialsDto } from './dto/update-shelter-credentials.dto';

@Controller('shelters')
export class SheltersController {
  private readonly logger = new Logger(SheltersController.name);

  constructor(private readonly sheltersService: SheltersService) {}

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
  async findAll() {
    return this.sheltersService.findAll();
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

