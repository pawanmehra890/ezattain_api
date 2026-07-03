import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { JwtStrategy } from "./strategies/jwt.strategy";
import { AuthUser } from "./entities/auth-user.entity";
import { CompanyRegistrationRequest } from "./entities/company-registration-request.entity";
import { LoginOtpLog } from "./entities/login-otp-log.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { Employee } from "../employees/entities/employee.entity";
import { EmployeeFacility } from "../employees/entities/employee-facility.entity";
import { EmailModule } from "../email/email.module";
import { SmsModule } from "../sms/sms.module";

@Module({
  imports: [
    PassportModule,
    EmailModule,
    SmsModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret:
          configService.get<string>("JWT_SECRET") ||
          "iugyftguhiuytfdrtfyguhijihugfhcdxguhiugyftdryutretyuftgxfchjgcfx",
        signOptions: { expiresIn: "24h" },
      }),
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature([
      AuthUser,
      CompanyRegistrationRequest,
      LoginOtpLog,
      Shelter,
      Employee,
      EmployeeFacility,
    ]),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  exports: [AuthService, TypeOrmModule],
})
export class AuthModule {}
