import { Controller, Post, Get, Patch, Body, HttpCode, HttpStatus, Request, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiBody } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { UpdateAdminPasswordDto } from './dto/update-admin-password.dto';
import { UpdateAdminProfileDto } from './dto/update-admin-profile.dto';
import { RequestOtpDto } from './dto/request-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyOtpResetPasswordDto } from './dto/verify-otp-reset-password.dto';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    @Post('login')
    @Public()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Step 1 of login – validate credentials and send OTP to email' })
    @ApiBody({ type: LoginDto })
    @ApiResponse({ status: 200, description: 'OTP sent to registered email' })
    @ApiResponse({ status: 401, description: 'Invalid credentials or inactive account' })
    async login(@Body() loginDto: LoginDto) {
        return this.authService.login(loginDto);
    }

    @Post('login/verify-otp')
    @Public()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Step 2 of login – verify OTP and receive access token' })
    @ApiBody({ type: VerifyOtpDto })
    @ApiResponse({ status: 200, description: 'Returns access_token and user object' })
    @ApiResponse({ status: 400, description: 'Invalid or expired OTP' })
    async verifyLoginOtp(@Body() verifyOtpDto: VerifyOtpDto) {
        return this.authService.verifyLoginOtp(verifyOtpDto);
    }

    @Get('login-otp-logs')
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Get login OTP logs (admin only)' })
    @ApiResponse({ status: 200, description: 'List of login OTP log entries' })
    @ApiResponse({ status: 400, description: 'Only admin can view login OTP logs' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getLoginOtpLogs(@Request() req: any) {
        if (req.user?.role !== 'admin') {
            throw new BadRequestException('Only admin can view login OTP logs');
        }
        return this.authService.getLoginOtpLogs();
    }

    @Get('admin')
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Get admin profile data (admin only)' })
    @ApiResponse({ status: 200, description: 'Admin profile data' })
    @ApiResponse({ status: 400, description: 'Only admin users can access this endpoint' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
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

    @Patch('admin/password')
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Update admin password (admin only)' })
    @ApiBody({ type: UpdateAdminPasswordDto })
    @ApiResponse({ status: 200, description: 'Password updated successfully' })
    @ApiResponse({ status: 400, description: 'Wrong current password or validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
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

    @Patch('admin/profile')
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Update admin personal profile – firstName, lastName, mobileNumber (admin only)' })
    @ApiBody({ type: UpdateAdminProfileDto })
    @ApiResponse({ status: 200, description: 'Profile updated successfully' })
    @ApiResponse({ status: 400, description: 'Validation error or not admin' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async updateAdminProfile(@Request() req: any, @Body() dto: UpdateAdminProfileDto) {
        const userRole = req.user?.role;
        const userEmail = req.user?.email;
        if (userRole !== 'admin') throw new BadRequestException('Only admin users can update admin profile');
        if (!userEmail) throw new BadRequestException('Email not found in token');
        return this.authService.updateAdminProfile(userEmail, dto);
    }

    @Post('forgot-password/request-otp')
    @Public()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Request OTP for password reset (public)' })
    @ApiBody({ type: RequestOtpDto })
    @ApiResponse({ status: 200, description: 'OTP sent to email if account exists' })
    @ApiResponse({ status: 400, description: 'Invalid email or role' })
    async requestOtp(@Body() requestOtpDto: RequestOtpDto) {
        return this.authService.requestOtp(requestOtpDto);
    }

    @Post('forgot-password/verify-otp')
    @Public()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Verify OTP for password reset (public)' })
    @ApiBody({ type: VerifyOtpDto })
    @ApiResponse({ status: 200, description: 'OTP verified successfully' })
    @ApiResponse({ status: 400, description: 'Invalid or expired OTP' })
    async verifyOtp(@Body() verifyOtpDto: VerifyOtpDto) {
        return this.authService.verifyOtp(verifyOtpDto);
    }

    @Post('forgot-password/reset-password')
    @Public()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Reset password after OTP verification (public)' })
    @ApiBody({ type: ResetPasswordDto })
    @ApiResponse({ status: 200, description: 'Password reset successfully' })
    @ApiResponse({ status: 400, description: 'Invalid email, role, or password too short' })
    async resetPassword(@Body() resetPasswordDto: ResetPasswordDto) {
        return this.authService.resetPassword(resetPasswordDto);
    }

    @Get('mfa')
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Get MFA (OTP login) status for the current user' })
    @ApiResponse({ status: 200, description: 'MFA status object' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getMfaStatus(@Request() req: any) {
        const email = req.user?.email;
        if (!email) throw new BadRequestException('Email not found in token');
        return this.authService.getMfaStatus(email);
    }

    @Patch('mfa')
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Enable or disable MFA (OTP login) for the current user' })
    @ApiBody({ schema: { type: 'object', properties: { mfaEnabled: { type: 'boolean', example: true } }, required: ['mfaEnabled'] } })
    @ApiResponse({ status: 200, description: 'MFA status updated' })
    @ApiResponse({ status: 400, description: 'mfaEnabled must be a boolean' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async updateMfaStatus(@Request() req: any, @Body() body: { mfaEnabled: boolean }) {
        const email = req.user?.email;
        if (!email) throw new BadRequestException('Email not found in token');
        if (typeof body.mfaEnabled !== 'boolean') throw new BadRequestException('mfaEnabled must be a boolean');
        return this.authService.updateMfaStatus(email, body.mfaEnabled);
    }
}
