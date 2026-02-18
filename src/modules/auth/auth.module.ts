import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { AuthUser, AuthUserSchema } from './entities/auth-user.entity';
import { LoginOtpLog, LoginOtpLogSchema } from './entities/login-otp-log.entity';
import { Facility, FacilitySchema } from '../facilities/entities/facility.entity';
import { Employee, EmployeeSchema } from '../employees/entities/employee.entity';
import { EmailModule } from '../email/email.module';

@Module({
    imports: [
        PassportModule,
        EmailModule,
        JwtModule.registerAsync({
            imports: [ConfigModule],
            useFactory: async (configService: ConfigService) => ({
                secret: configService.get<string>('JWT_SECRET') || 'iugyftguhiuytfdrtfyguhijihugfhcdxguhiugyftdryutretyuftgxfchjgcfx',
                signOptions: { expiresIn: '24h' },
            }),
            inject: [ConfigService],
        }),
        MongooseModule.forFeature([
            { name: AuthUser.name, schema: AuthUserSchema },
            { name: LoginOtpLog.name, schema: LoginOtpLogSchema },
            { name: Facility.name, schema: FacilitySchema },
            { name: Employee.name, schema: EmployeeSchema },
        ]),
    ],
    controllers: [AuthController],
    providers: [AuthService, JwtStrategy],
    exports: [AuthService, MongooseModule],
})
export class AuthModule { }

