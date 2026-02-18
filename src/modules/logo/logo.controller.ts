import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Request,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { LogoService } from './logo.service';
import { UploadLogoDto } from './dto/upload-logo.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@Controller('logo')
@UseGuards(JwtAuthGuard)
export class LogoController {
  constructor(private readonly logoService: LogoService) { }

  // Admin: Upload/Update Admin Logo (Accessible by both Admin and Facility users)
  @Post('admin')
  @HttpCode(HttpStatus.OK)
  async uploadAdminLogo(@Body() uploadLogoDto: UploadLogoDto, @Request() req: any) {
    const userRole = req.user?.role;
    
    // Allow both admin and facility users to upload admin logo
    if (userRole !== 'admin' && userRole !== 'facility') {
      throw new BadRequestException('Only admin and facility users can upload admin logo');
    }
    
    return this.logoService.uploadAdminLogo(uploadLogoDto.file);
  }

  // Get Admin Logo (Accessible by both Admin and Facility users)
  @Get('admin')
  @HttpCode(HttpStatus.OK)
  async getAdminLogo() {
    // Both admin and facility users can access admin logo
    return this.logoService.getAdminLogo();
  }

  // Facility: Upload/Update Own Logo (Token-based - uses facilityId from token)
  @Post('facility')
  @HttpCode(HttpStatus.OK)
  async uploadFacilityLogoByToken(@Body() uploadLogoDto: UploadLogoDto, @Request() req: any) {
    const userRole = req.user?.role;
    const facilityId = req.user?.facilityId;

    if (userRole !== 'facility') {
      throw new BadRequestException('Only facility users can upload their own logo');
    }

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.logoService.uploadFacilityLogo(facilityId, uploadLogoDto.file);
  }

  // Upload/Update Facility Logo by ID (Admin can update any, Facility can update their own)
  @Post('facility/:facilityId')
  @HttpCode(HttpStatus.OK)
  async uploadFacilityLogo(
    @Param('facilityId') facilityId: string,
    @Body() uploadLogoDto: UploadLogoDto,
    @Request() req: any,
  ) {
    const userRole = req.user?.role;
    const tokenFacilityId = req.user?.facilityId;

    // Admin can update any facility's logo
    if (userRole === 'admin') {
      return this.logoService.uploadFacilityLogo(facilityId, uploadLogoDto.file);
    }

    // Facility users can only update their own logo
    if (userRole === 'facility') {
      if (!tokenFacilityId) {
        throw new BadRequestException('Facility ID not found in token');
      }
      if (tokenFacilityId !== facilityId) {
        throw new BadRequestException('You can only update your own facility logo');
      }
      return this.logoService.uploadFacilityLogo(facilityId, uploadLogoDto.file);
    }

    throw new BadRequestException('Unauthorized to upload facility logo');
  }

  // Get Facility Logo by ID (Admin can get any, Facility can get their own)
  @Get('facility/:facilityId')
  @HttpCode(HttpStatus.OK)
  async getFacilityLogo(@Param('facilityId') facilityId: string, @Request() req: any) {
    const userRole = req.user?.role;
    const tokenFacilityId = req.user?.facilityId;

    // Admin can get any facility's logo
    if (userRole === 'admin') {
      return this.logoService.getFacilityLogo(facilityId);
    }

    // Facility users can get their own logo or any (if you want to allow viewing others)
    // For now, allowing facility users to get any facility's logo
    // If you want to restrict, uncomment the check below:
    // if (userRole === 'facility' && tokenFacilityId !== facilityId) {
    //   throw new BadRequestException('You can only view your own facility logo');
    // }

    return this.logoService.getFacilityLogo(facilityId);
  }

  // Get Facility Logo (Token-based - uses facilityId from token) - Optional convenience endpoint
  @Get('facility')
  @HttpCode(HttpStatus.OK)
  async getFacilityLogoByToken(@Request() req: any) {
    const facilityId = req.user?.facilityId;
    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }
    return this.logoService.getFacilityLogo(facilityId);
  }

  // Get All Logos (Admin + Facility)
  @Get('all')
  @HttpCode(HttpStatus.OK)
  async getAllLogos(@Request() req: any) {
    const facilityId = req.user?.facilityId;
    return this.logoService.getAllLogos(facilityId);
  }
}
