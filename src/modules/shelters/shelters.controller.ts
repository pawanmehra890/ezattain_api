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
} from '@nestjs/common';
import { SheltersService } from './shelters.service';
import { CreateShelterDto } from './dto/create-shelter.dto';
import { UpdateShelterCredentialsDto } from './dto/update-shelter-credentials.dto';

@Controller('shelters')
export class SheltersController {
  constructor(private readonly sheltersService: SheltersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createShelterDto: CreateShelterDto) {
    return this.sheltersService.create(createShelterDto);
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

