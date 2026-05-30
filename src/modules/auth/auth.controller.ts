import { Controller, Post, Get, Patch, Delete, Body, HttpCode, HttpStatus, Request, BadRequestException, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { SignupDto } from './dto/signup.dto';
import { CompanyRegisterDto } from './dto/company-register.dto';
import { CompanyRegisterVerifyDto } from './dto/company-register-verify.dto';
import { CompanyLoginDto } from './dto/company-login.dto';
import { CompanyActivateDto } from './dto/company-activate.dto';
import { CreateTeamMemberDto, UpdateTeamMemberDto } from './dto/team-member.dto';
import { UpdateAdminPasswordDto } from './dto/update-admin-password.dto';
import { UpdateAdminProfileDto } from './dto/update-admin-profile.dto';
import { RequestOtpDto } from './dto/request-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyOtpResetPasswordDto } from './dto/verify-otp-reset-password.dto';
import { Public } from '../../common/decorators/public.decorator';
import { isAdminRole, isSuperAdmin } from '../../common/utils/role.utils';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    @Post('signup')
    @Public()
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Company signup – create a new company account (legacy direct signup)' })
    @ApiBody({ type: SignupDto })
    @ApiResponse({ status: 201, description: 'Company account created successfully' })
    @ApiResponse({ status: 409, description: 'Email already in use' })
    async signup(@Body() signupDto: SignupDto) {
        return this.authService.signup(signupDto);
    }

    @Post('company-register/send-otp')
    @Public()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Send OTP to mobile for company registration' })
    @ApiBody({ type: CompanyRegisterDto })
    @ApiResponse({ status: 200, description: 'OTP sent to mobile' })
    async sendCompanyRegisterOtp(@Body() dto: CompanyRegisterDto) {
        return this.authService.sendCompanyRegistrationOtp(dto);
    }

    @Post('company-register')
    @Public()
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Verify mobile OTP and submit company registration request' })
    @ApiBody({ type: CompanyRegisterVerifyDto })
    @ApiResponse({ status: 201, description: 'Registration submitted successfully' })
    async registerCompany(@Body() dto: CompanyRegisterVerifyDto) {
        return this.authService.registerCompanyRequest(dto);
    }

    @Get('company-registrations')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'List company registration requests (admin only)' })
    async getCompanyRegistrations(@Request() req: any) {
        if (!isAdminRole(req.user?.role)) throw new BadRequestException('Only admin can view company registrations');
        return this.authService.getCompanyRegistrationRequests();
    }

    @Get('companies')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'List registered company accounts (admin only)' })
    @ApiQuery({ name: 'page', required: false, example: 1 })
    @ApiQuery({ name: 'limit', required: false, example: 20 })
    @ApiResponse({ status: 200, description: 'Paginated list of activated company accounts' })
    @ApiResponse({ status: 400, description: 'Only admin can view registered companies' })
    async getRegisteredCompanies(
        @Request() req: any,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
    ) {
        if (!isAdminRole(req.user?.role)) {
            throw new BadRequestException('Only admin can view registered companies');
        }
        return this.authService.getRegisteredCompanies(Number(page) || 1, Number(limit) || 20);
    }

    @Get('company-registrations/:id')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Get a company registration request (admin only)' })
    @ApiParam({ name: 'id', description: 'Registration request UUID' })
    async getCompanyRegistration(@Param('id') id: string, @Request() req: any) {
        if (req.user?.role !== 'admin') throw new BadRequestException('Only admin can view company registrations');
        return this.authService.getCompanyRegistrationRequest(id);
    }

    @Post('company-registrations/:id/approve')
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Approve company registration and send activation email (admin only)' })
    @ApiParam({ name: 'id', description: 'Registration request UUID' })
    async approveCompanyRegistration(@Param('id') id: string, @Request() req: any) {
        if (req.user?.role !== 'admin') throw new BadRequestException('Only admin can approve company registrations');
        const adminUserId = req.user?.userId;
        if (!adminUserId) throw new BadRequestException('Admin user ID not found in token');
        return this.authService.approveCompanyRegistration(id, adminUserId);
    }

    @Get('company-activation/:token')
    @Public()
    @ApiOperation({ summary: 'Get pre-filled registration data for activation link (public)' })
    @ApiParam({ name: 'token', description: 'Activation token from email' })
    async getCompanyActivation(@Param('token') token: string) {
        return this.authService.getCompanyActivationDetails(token);
    }

    @Post('company-activation/:token')
    @Public()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Complete company signup by setting password (public)' })
    @ApiParam({ name: 'token', description: 'Activation token from email' })
    @ApiBody({ type: CompanyActivateDto })
    async activateCompany(@Param('token') token: string, @Body() dto: CompanyActivateDto) {
        return this.authService.activateCompanyAccount(token, dto);
    }

    @Post('company/login')
    @Public()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Company login step 1 – validate credentials and send OTP via email or SMS' })
    @ApiBody({ type: CompanyLoginDto })
    async companyLogin(@Body() dto: CompanyLoginDto) {
        return this.authService.companyLogin(dto);
    }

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
    async getLoginOtpLogs(@Request() req: any, @Query('page') page?: string, @Query('limit') limit?: string) {
        if (req.user?.role !== 'admin') {
            throw new BadRequestException('Only admin can view login OTP logs');
        }
        return this.authService.getLoginOtpLogs(Number(page) || 1, Number(limit) || 10);
    }

    @Get('admin')
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Get profile data for the current user (admin/company)' })
    @ApiResponse({ status: 200, description: 'Profile data' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getAdminData(@Request() req: any) {
        const userEmail = req.user?.email;
        if (!userEmail) throw new BadRequestException('Email not found in token');
        return this.authService.getAdminData(userEmail);
    }

    @Patch('admin/password')
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Update password for the current user (admin/company)' })
    @ApiBody({ type: UpdateAdminPasswordDto })
    @ApiResponse({ status: 200, description: 'Password updated successfully' })
    @ApiResponse({ status: 400, description: 'Wrong current password or validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async updateAdminPassword(@Request() req: any, @Body() updatePasswordDto: UpdateAdminPasswordDto) {
        const userEmail = req.user?.email;
        if (!userEmail) throw new BadRequestException('Email not found in token');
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
        //if (userRole !== 'admin') throw new BadRequestException('Only admin users can update admin profile');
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

    // ─── Team Members ──────────────────────────────────────────────────────────

    @Post('team-members')
    @HttpCode(HttpStatus.CREATED)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Create a team member (admin only)' })
    @ApiBody({ type: CreateTeamMemberDto })
    @ApiResponse({ status: 201, description: 'Team member created' })
    async createTeamMember(@Body() dto: CreateTeamMemberDto, @Request() req: any) {
        if (!isSuperAdmin(req.user)) throw new BadRequestException('Only admin can manage team members');
        const adminUserId = req.user?.userId || req.user?.id;
        return this.authService.createTeamMember(dto, adminUserId);
    }

    @Get('team-members')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'List all team members (admin only)' })
    @ApiResponse({ status: 200, description: 'Array of team members' })
    async getTeamMembers(@Request() req: any) {
        if (!isSuperAdmin(req.user)) throw new BadRequestException('Only admin can view team members');
        const adminUserId = req.user?.userId || req.user?.id;
        return this.authService.getTeamMembers(adminUserId);
    }

    @Patch('team-members/:id')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Update a team member (admin only)' })
    @ApiParam({ name: 'id', description: 'Team member UUID' })
    @ApiBody({ type: UpdateTeamMemberDto })
    @ApiResponse({ status: 200, description: 'Team member updated' })
    async updateTeamMember(@Param('id') id: string, @Body() dto: UpdateTeamMemberDto, @Request() req: any) {
        if (!isSuperAdmin(req.user)) throw new BadRequestException('Only admin can manage team members');
        const adminUserId = req.user?.userId || req.user?.id;
        return this.authService.updateTeamMember(id, dto, adminUserId);
    }

    @Delete('team-members/:id')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Delete a team member (admin only)' })
    @ApiParam({ name: 'id', description: 'Team member UUID' })
    @ApiResponse({ status: 200, description: 'Team member deleted' })
    async deleteTeamMember(@Param('id') id: string, @Request() req: any) {
        if (!isSuperAdmin(req.user)) throw new BadRequestException('Only admin can manage team members');
        const adminUserId = req.user?.userId || req.user?.id;
        return this.authService.deleteTeamMember(id, adminUserId);
    }
}
