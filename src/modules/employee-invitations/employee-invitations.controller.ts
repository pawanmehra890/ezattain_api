import { Controller, Get, Post, Delete, Param, Body, Query, HttpCode, HttpStatus, Req } from '@nestjs/common';
import { EmployeeInvitationsService } from './employee-invitations.service';
import { CreateEmployeeInvitationDto } from './dto/create-employee-invitation.dto';
import { SubmitVerificationDto } from './dto/submit-verification.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { Public } from '../../common/decorators/public.decorator';

@Controller('employee-invitations')
export class EmployeeInvitationsController {
  constructor(private readonly service: EmployeeInvitationsService) { }

  @Public()
  @Get('verify-token')
  async verifyToken(@Query('token') token: string) {
    return this.service.verifyToken(token);
  }

  @Public()
  @Post('submit-verification')
  @HttpCode(HttpStatus.OK)
  async submitVerification(@Body() dto: SubmitVerificationDto) {
    return this.service.submitVerification(dto);
  }

  @Public()
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.service.verifyOtp(dto);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async inviteEmployee(@Body() dto: CreateEmployeeInvitationDto, @Req() req: any) {
    return this.service.inviteEmployee(dto, req.user);
  }

  @Get()
  async findAll(@Req() req: any) {
    const companyId = req.user?.companyId;
    const shelterId = req.user?.shelterId;
    const role = req.user?.role;
    return this.service.findAll({ companyId, shelterId, role });
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: any) {
    return this.service.remove(id, req.user);
  }
}
