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

  // Admin: Upload/Update Admin Logo (Accessible by both Admin and Shelter users)
  @Post('admin')
  @HttpCode(HttpStatus.OK)
  async uploadAdminLogo(@Body() uploadLogoDto: UploadLogoDto, @Request() req: any) {
    const userRole = req.user?.role;
    
    // Allow both admin and shelter users to upload admin logo
    if (userRole !== 'admin' && userRole !== 'shelter') {
      throw new BadRequestException('Only admin and shelter users can upload admin logo');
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

  // Shelter: Upload/Update Own Logo (Token-based - uses shelterId from token)
  @Post('shelter')
  @HttpCode(HttpStatus.OK)
  async uploadShelterLogoByToken(@Body() uploadLogoDto: UploadLogoDto, @Request() req: any) {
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

  // Upload/Update Shelter Logo by ID (Admin can update any, Shelter can update their own)
  @Post('shelter/:shelterId')
  @HttpCode(HttpStatus.OK)
  async uploadShelterLogo(
    @Param('shelterId') shelterId: string,
    @Body() uploadLogoDto: UploadLogoDto,
    @Request() req: any,
  ) {
    const userRole = req.user?.role;
    const tokenShelterId = req.user?.shelterId;

    // Admin can update any shelter's logo
    if (userRole === 'admin') {
      return this.logoService.uploadShelterLogo(shelterId, uploadLogoDto.file);
    }

    // Shelter users can only update their own logo
    if (userRole === 'shelter') {
      if (!tokenShelterId) {
        throw new BadRequestException('Shelter ID not found in token');
      }
      if (tokenShelterId !== shelterId) {
        throw new BadRequestException('You can only update your own shelter logo');
      }
      return this.logoService.uploadShelterLogo(shelterId, uploadLogoDto.file);
    }

    throw new BadRequestException('Unauthorized to upload shelter logo');
  }

  // Get Shelter Logo by ID (Admin can get any, Shelter can get their own)
  @Get('shelter/:shelterId')
  @HttpCode(HttpStatus.OK)
  async getShelterLogo(@Param('shelterId') shelterId: string, @Request() req: any) {
    const userRole = req.user?.role;
    const tokenShelterId = req.user?.shelterId;

    // Admin can get any shelter's logo
    if (userRole === 'admin') {
      return this.logoService.getShelterLogo(shelterId);
    }

    // Shelter users can get their own logo or any (if you want to allow viewing others)
    // For now, allowing shelter users to get any shelter's logo
    // If you want to restrict, uncomment the check below:
    // if (userRole === 'shelter' && tokenShelterId !== shelterId) {
    //   throw new BadRequestException('You can only view your own shelter logo');
    // }

    return this.logoService.getShelterLogo(shelterId);
  }

  // Get Shelter Logo (Token-based - uses shelterId from token) - Optional convenience endpoint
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
