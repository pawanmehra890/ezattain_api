import { Controller, Post, Get, Patch, Body, HttpCode, HttpStatus, Request, BadRequestException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { UpdateAdminPasswordDto } from './dto/update-admin-password.dto';
import { UpdateAdminProfileDto } from './dto/update-admin-profile.dto';
import { RequestOtpDto } from './dto/request-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyOtpResetPasswordDto } from './dto/verify-otp-reset-password.dto';
import { Public } from '../../common/decorators/public.decorator';

@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    // Login: validate email+password, send OTP to email. Then call POST /auth/login/verify-otp to get access_token.
    @Post('login')
    @Public()
    @HttpCode(HttpStatus.OK)
    async login(@Body() loginDto: LoginDto) {
        return this.authService.login(loginDto);
    }

    // Verify OTP and return access_token + user. Logs to login_otp_logs.
    @Post('login/verify-otp')
    @Public()
    @HttpCode(HttpStatus.OK)
    async verifyLoginOtp(@Body() verifyOtpDto: VerifyOtpDto) {
        return this.authService.verifyLoginOtp(verifyOtpDto);
    }

    // Get login OTP verification logs (same user/session info as at login). Admin only.
    @Get('login-otp-logs')
    @HttpCode(HttpStatus.OK)
    async getLoginOtpLogs(@Request() req: any) {
        if (req.user?.role !== 'admin') {
            throw new BadRequestException('Only admin can view login OTP logs');
        }
        return this.authService.getLoginOtpLogs();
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

    // Update admin personal profile (firstName, lastName, mobileNumber)
    @Patch('admin/profile')
    @HttpCode(HttpStatus.OK)
    async updateAdminProfile(@Request() req: any, @Body() dto: UpdateAdminProfileDto) {
        const userRole = req.user?.role;
        const userEmail = req.user?.email;
        if (userRole !== 'admin') throw new BadRequestException('Only admin users can update admin profile');
        if (!userEmail) throw new BadRequestException('Email not found in token');
        return this.authService.updateAdminProfile(userEmail, dto);
    }

    // Request OTP for password reset (public endpoint)
    @Post('forgot-password/request-otp')
    @Public()
    @HttpCode(HttpStatus.OK)
    async requestOtp(@Body() requestOtpDto: RequestOtpDto) {
        return this.authService.requestOtp(requestOtpDto);
    }

    // Verify OTP (public endpoint)
    @Post('forgot-password/verify-otp')
    @Public()
    @HttpCode(HttpStatus.OK)
    async verifyOtp(@Body() verifyOtpDto: VerifyOtpDto) {
        return this.authService.verifyOtp(verifyOtpDto);
    }

    // Reset password after OTP verification (public endpoint)
    @Post('forgot-password/reset-password')
    @Public()
    @HttpCode(HttpStatus.OK)
    async resetPassword(@Body() resetPasswordDto: ResetPasswordDto) {
        return this.authService.resetPassword(resetPasswordDto);
    }

    // Get MFA status for the current user
    @Get('mfa')
    @HttpCode(HttpStatus.OK)
    async getMfaStatus(@Request() req: any) {
        const email = req.user?.email;
        if (!email) throw new BadRequestException('Email not found in token');
        return this.authService.getMfaStatus(email);
    }

    // Enable or disable MFA for the current user
    @Patch('mfa')
    @HttpCode(HttpStatus.OK)
    async updateMfaStatus(@Request() req: any, @Body() body: { mfaEnabled: boolean }) {
        const email = req.user?.email;
        if (!email) throw new BadRequestException('Email not found in token');
        if (typeof body.mfaEnabled !== 'boolean') throw new BadRequestException('mfaEnabled must be a boolean');
        return this.authService.updateMfaStatus(email, body.mfaEnabled);
    }
}

