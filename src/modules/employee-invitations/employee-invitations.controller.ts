import { Controller, Get, Post, Body, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { EmployeeInvitationsService } from './employee-invitations.service';
import { SubmitVerificationDto } from './dto/submit-verification.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { Public } from '../../common/decorators/public.decorator';

@Controller('employee-invitations')
export class EmployeeInvitationsController {
  constructor(private readonly service: EmployeeInvitationsService) {}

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
}
