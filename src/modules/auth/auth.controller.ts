import { Controller, Post, Get, Patch, Body, HttpCode, HttpStatus, Request, BadRequestException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { UpdateAdminPasswordDto } from './dto/update-admin-password.dto';
import { Public } from '../../common/decorators/public.decorator';

@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    @Post('login')
    @Public()
    @HttpCode(HttpStatus.OK)
    async login(@Body() loginDto: LoginDto) {
        return this.authService.login(loginDto);
    }

    // Get admin data (admin only)
    @Get('admin')
    @HttpCode(HttpStatus.OK)
    async getAdminData(@Request() req: any) {
        const userRole = req.user?.role;
        const userEmail = req.user?.email;

        if (userRole !== 'admin') {
            throw new BadRequestException('Only admin users can access this endpoint');
        }

        if (!userEmail) {
            throw new BadRequestException('Email not found in token');
        }

        return this.authService.getAdminData(userEmail);
    }

    // Update admin password (admin only)
    @Patch('admin/password')
    @HttpCode(HttpStatus.OK)
    async updateAdminPassword(@Request() req: any, @Body() updatePasswordDto: UpdateAdminPasswordDto) {
        const userRole = req.user?.role;
        const userEmail = req.user?.email;

        if (userRole !== 'admin') {
            throw new BadRequestException('Only admin users can update password');
        }

        if (!userEmail) {
            throw new BadRequestException('Email not found in token');
        }

        return this.authService.updateAdminPassword(userEmail, updatePasswordDto);
    }
}

