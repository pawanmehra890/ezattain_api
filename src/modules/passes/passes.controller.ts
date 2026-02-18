import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Request,
  HttpCode,
  HttpStatus,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PassesService } from './passes.service';
import { CreateClientPassDto } from './dto/create-client-pass.dto';

@Controller('passes')
export class PassesController {
  constructor(private readonly passesService: PassesService) { }

  /** Facility or staff creates a pass for a client. createdAt is set automatically; start/end date and time in body. */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createClientPassDto: CreateClientPassDto, @Request() req: any) {
    if (req.user?.role !== 'facility' && req.user?.role !== 'staff') {
      throw new ForbiddenException('Only facility or staff can create a client pass');
    }

    const facilityId = req.user?.facilityId;
    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.passesService.create(createClientPassDto, facilityId);
  }

  /** List all passes for the facility. Each pass includes isExpired (true when now > endDate+endTime). */
  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(@Request() req: any) {
    const facilityId = req.user?.facilityId;
    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.passesService.findAllByFacility(facilityId);
  }

  /** Pass history by clientId (MongoDB ObjectId) or enrollId (number). GET /passes/client/102333 or /passes/client/697730c700daf285453bc669 */
  @Get('client/:idOrEnrollId')
  @HttpCode(HttpStatus.OK)
  async getPassHistoryByClientOrEnrollId(@Param('idOrEnrollId') idOrEnrollId: string, @Request() req: any) {
    const facilityId = req.user?.facilityId;
    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.passesService.findByClientIdOrEnrollId(idOrEnrollId, facilityId);
  }

  /** Pass history by enrollId: all passes for this enrollId in your facility. */
  @Get('enroll/:enrollId')
  @HttpCode(HttpStatus.OK)
  async getPassHistoryByEnrollId(@Param('enrollId') enrollId: string, @Request() req: any) {
    const facilityId = req.user?.facilityId;
    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.passesService.findByEnrollId(Number(enrollId), facilityId);
  }
}
