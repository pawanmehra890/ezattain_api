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
  constructor(private readonly logoService: LogoService) {}

  // Admin: Upload/Update Admin Logo
  @Post('admin')
  @HttpCode(HttpStatus.OK)
  async uploadAdminLogo(@Body() uploadLogoDto: UploadLogoDto, @Request() req: any) {
    const userRole = req.user?.role;
    if (userRole !== 'admin') {
      throw new BadRequestException('Only admin can upload admin logo');
    }
    return this.logoService.uploadAdminLogo(uploadLogoDto.file);
  }

  // Get Admin Logo (Accessible by both Admin and Shelter users)
  @Get('admin')
  @HttpCode(HttpStatus.OK)
  async getAdminLogo() {
    // Both admin and shelter users can access admin logo
    return this.logoService.getAdminLogo();
  }

  // Admin: Upload/Update Shelter Logo
  @Post('shelter/:shelterId')
  @HttpCode(HttpStatus.OK)
  async uploadShelterLogoByAdmin(
    @Param('shelterId') shelterId: string,
    @Body() uploadLogoDto: UploadLogoDto,
    @Request() req: any,
  ) {
    const userRole = req.user?.role;
    if (userRole !== 'admin') {
      throw new BadRequestException('Only admin can upload shelter logos');
    }
    return this.logoService.uploadShelterLogoByAdmin(shelterId, uploadLogoDto.file);
  }

  // Shelter: Upload/Update Own Logo
  @Post('shelter')
  @HttpCode(HttpStatus.OK)
  async uploadShelterLogo(@Body() uploadLogoDto: UploadLogoDto, @Request() req: any) {
    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;

    if (userRole !== 'shelter') {
      throw new BadRequestException('Only shelter users can upload their own logo');
    }

    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    return this.logoService.uploadShelterLogo(shelterId, uploadLogoDto.file);
  }

  // Get Shelter Logo by ID (Admin can get any shelter's logo) - Must come before token-based route
  @Get('shelter/:shelterId')
  @HttpCode(HttpStatus.OK)
  async getShelterLogo(@Param('shelterId') shelterId: string) {
    return this.logoService.getShelterLogo(shelterId);
  }

  // Get Shelter Logo (Token-based - uses shelterId from token)
  @Get('shelter')
  @HttpCode(HttpStatus.OK)
  async getShelterLogoByToken(@Request() req: any) {
    const shelterId = req.user?.shelterId;
    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }
    return this.logoService.getShelterLogo(shelterId);
  }

  // Get All Logos (Admin + Shelter)
  @Get('all')
  @HttpCode(HttpStatus.OK)
  async getAllLogos(@Request() req: any) {
    const shelterId = req.user?.shelterId;
    return this.logoService.getAllLogos(shelterId);
  }
}
