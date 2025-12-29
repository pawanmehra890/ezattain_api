import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { AuthUser, AuthUserDocument } from './entities/auth-user.entity';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
    constructor(
        @InjectModel(AuthUser.name) private userModel: Model<AuthUserDocument>,
        private jwtService: JwtService,
    ) {
        // Initialize admin user on service creation
        this.initializeAdmin();
    }

    async initializeAdmin() {
        const adminEmail = 'admin@gmail.com';
        const adminPassword = 'password';

        const existingAdmin = await this.userModel.findOne({ email: adminEmail });
        if (!existingAdmin) {
            const hashedPassword = await bcrypt.hash(adminPassword, 10);
            await this.userModel.create({
                email: adminEmail,
                password: hashedPassword,
                role: 'admin',
                isActive: true,
            });
            console.log('✅ Admin user created: admin@gmail.com / password');
        }
    }
    

    async validateUser(email: string, password: string): Promise<any> {
        const user = await this.userModel.findOne({ email });
        if (!user) {
            throw new UnauthorizedException('Invalid credentials');
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            throw new UnauthorizedException('Invalid credentials');
        }

        if (!user.isActive) {
            throw new UnauthorizedException('User account is inactive');
        }

        return {
            email: user.email,
            role: user.role,
            userId: user._id.toString(),
        };
    }

    async login(loginDto: LoginDto) {
        const user = await this.validateUser(loginDto.email, loginDto.password);

        const payload = {
            email: user.email,
            role: user.role,
            userId: user.userId,
        };

        return {
            access_token: this.jwtService.sign(payload),
            user: {
                email: user.email,
                role: user.role,
            },
        };
    }
}

