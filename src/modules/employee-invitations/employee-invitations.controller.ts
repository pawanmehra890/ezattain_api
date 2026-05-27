import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';
import { EmployeeInvitationsService } from './employee-invitations.service';
import { CreateEmployeeInvitationDto } from './dto/create-employee-invitation.dto';
import { resolveListScope } from '../../common/utils/company-scope.utils';

@ApiTags('Employee Invitations')
@ApiBearerAuth()
@Controller('employee-invitations')
export class EmployeeInvitationsController {
  constructor(
    private readonly invitationsService: EmployeeInvitationsService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new employee self-verification invitation and send email' })
  @ApiBody({ type: CreateEmployeeInvitationDto })
  @ApiResponse({ status: 201, description: 'Invitation created successfully' })
  @ApiResponse({ status: 400, description: 'Shelter ID is required / Validation error' })
  @ApiResponse({ status: 409, description: 'Email address already registered or has a pending invitation' })
  async create(@Body() createDto: CreateEmployeeInvitationDto, @Request() req: any) {
    return this.invitationsService.create(createDto, req.user);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List all employee invitations scoped by requester company or shelter' })
  @ApiQuery({ name: 'shelterId', required: false, description: 'Filter by shelter ID (optional)' })
  @ApiResponse({ status: 200, description: 'Array of invitations' })
  async findAll(@Request() req: any, @Query('shelterId') shelterIdParam?: string) {
    const scope = resolveListScope(
      req.user?.role,
      req.user?.userId,
      req.user?.shelterId,
      shelterIdParam,
    );
    return this.invitationsService.findAll(scope);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel/Delete an employee self-verification invitation' })
  @ApiParam({ name: 'id', description: 'Invitation ID (UUID)' })
  @ApiResponse({ status: 200, description: 'Invitation deleted successfully' })
  @ApiResponse({ status: 404, description: 'Invitation not found' })
  @ApiResponse({ status: 401, description: 'Unauthorized scope deletion' })
  async remove(@Param('id') id: string, @Request() req: any) {
    const scope = resolveListScope(
      req.user?.role,
      req.user?.userId,
      req.user?.shelterId,
    );
    return this.invitationsService.remove(id, scope);
  }
}
