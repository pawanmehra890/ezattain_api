import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  Req,
  BadRequestException,
} from "@nestjs/common";
import { EmployeeInvitationsService } from "./employee-invitations.service";
import { CreateEmployeeInvitationDto } from "./dto/create-employee-invitation.dto";
import { SubmitVerificationDto } from "./dto/submit-verification.dto";
import { VerifyOtpDto } from "./dto/verify-otp.dto";
import { VerifyEmployeeInvitationDto } from "./dto/verify-employee-invitation.dto";
import { RejectEmployeeInvitationDto } from "./dto/reject-employee-invitation.dto";
import { Public } from "../../common/decorators/public.decorator";

@Controller("employee-invitations")
export class EmployeeInvitationsController {
  constructor(private readonly service: EmployeeInvitationsService) {}

  @Public()
  @Get("verify-token")
  async verifyToken(@Query("token") token: string) {
    return this.service.verifyToken(token);
  }

  @Public()
  @Get("by-token")
  async getInvitationByToken(@Query("token") token: string) {
    if (!token) throw new BadRequestException("Token is required.");
    return this.service.getInvitationByToken(token);
  }

  @Public()
  @Post("submit-verification")
  @HttpCode(HttpStatus.OK)
  async submitVerification(@Body() dto: SubmitVerificationDto) {
    return this.service.submitVerification(dto);
  }

  @Public()
  @Post("verify-otp")
  @HttpCode(HttpStatus.OK)
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.service.verifyOtp(dto);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async inviteEmployee(
    @Body() dto: CreateEmployeeInvitationDto,
    @Req() req: any,
  ) {
    return this.service.inviteEmployee(dto, req.user);
  }

  @Get()
  async findAll(@Req() req: any) {
    const userId = req.user?.userId;
    const companyId =
      req.user?.role === "company" ? userId : req.user?.companyId;
    const shelterId = req.user?.shelterId;
    const role = req.user?.role;
    return this.service.findAll({ companyId, shelterId, role, userId });
  }

  @Post("verify")
  @HttpCode(HttpStatus.OK)
  async verifyEmployeeInvitationBody(@Body() dto: VerifyEmployeeInvitationDto) {
    const id = dto.id;
    if (!id) throw new BadRequestException("Invitation ID is required.");
    return this.service.verifyEmployeeInvitation(id, dto);
  }

  @Post(":id/verify")
  @HttpCode(HttpStatus.OK)
  async verifyEmployeeInvitationParam(
    @Param("id") id: string,
    @Body() dto: VerifyEmployeeInvitationDto,
  ) {
    return this.service.verifyEmployeeInvitation(id, dto);
  }

  @Post("reject")
  @HttpCode(HttpStatus.OK)
  async rejectEmployeeInvitationBody(@Body() dto: RejectEmployeeInvitationDto) {
    const id = dto.id;
    if (!id) throw new BadRequestException("Invitation ID is required.");
    return this.service.rejectEmployeeInvitation(id, dto);
  }

  @Post(":id/reject")
  @HttpCode(HttpStatus.OK)
  async rejectEmployeeInvitationParam(
    @Param("id") id: string,
    @Body() dto: RejectEmployeeInvitationDto,
  ) {
    return this.service.rejectEmployeeInvitation(id, dto);
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @Req() req: any) {
    return this.service.remove(id, req.user);
  }
}
