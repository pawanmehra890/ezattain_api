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

  /** Shelter or staff creates a pass for a client. createdAt is set automatically; start/end date and time in body. */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createClientPassDto: CreateClientPassDto, @Request() req: any) {
    if (req.user?.role !== 'shelter' && req.user?.role !== 'staff') {
      throw new ForbiddenException('Only shelter or staff can create a client pass');
    }

    const shelterId = req.user?.shelterId;
    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    return this.passesService.create(createClientPassDto, shelterId);
  }

  /** List all passes for the shelter. Each pass includes isExpired (true when now > endDate+endTime). */
  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(@Request() req: any) {
    const shelterId = req.user?.shelterId;
    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    return this.passesService.findAllByShelter(shelterId);
  }

  /** Pass history by clientId (MongoDB ObjectId) or enrollId (number). GET /passes/client/102333 or /passes/client/697730c700daf285453bc669 */
  @Get('client/:idOrEnrollId')
  @HttpCode(HttpStatus.OK)
  async getPassHistoryByClientOrEnrollId(@Param('idOrEnrollId') idOrEnrollId: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    return this.passesService.findByClientIdOrEnrollId(idOrEnrollId, shelterId);
  }

  /** Pass history by enrollId: all passes for this enrollId in your shelter. */
  @Get('enroll/:enrollId')
  @HttpCode(HttpStatus.OK)
  async getPassHistoryByEnrollId(@Param('enrollId') enrollId: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    return this.passesService.findByEnrollId(Number(enrollId), shelterId);
  }
}
