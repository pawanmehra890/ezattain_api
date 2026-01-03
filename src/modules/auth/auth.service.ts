import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { AuthUser, AuthUserDocument } from './entities/auth-user.entity';
import { LoginDto } from './dto/login.dto';
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';
import { Employee, EmployeeDocument } from '../employees/entities/employee.entity';

@Injectable()
export class AuthService {
    constructor(
        @InjectModel(AuthUser.name) private userModel: Model<AuthUserDocument>,
        @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
        @InjectModel(Employee.name) private employeeModel: Model<EmployeeDocument>,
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

        let shelterId: string | undefined = user.shelterId;
        let employeeId: string | undefined = undefined;

        // If shelterId is not in auth user, try to find it from shelter or employee
        if (!shelterId) {
            if (user.role === 'shelter') {
                // Find shelter by email
                const shelter = await this.shelterModel.findOne({ email: user.email }).exec();
                if (shelter) {
                    shelterId = shelter._id.toString();
                    // Update auth user with shelterId
                    await this.userModel.findByIdAndUpdate(user._id, { shelterId }).exec();
                }
            } else if (user.role === 'staff') {
                // Find employee by email
                const employee = await this.employeeModel.findOne({ email: user.email }).exec();
                if (employee) {
                    shelterId = employee.shelterId.toString();
                    employeeId = employee._id.toString(); // Get employee ID
                    // Update auth user with shelterId
                    await this.userModel.findByIdAndUpdate(user._id, { shelterId }).exec();
                }
            }
        } else if (user.role === 'staff') {
            // If shelterId exists, still get employeeId
            const employee = await this.employeeModel.findOne({ email: user.email }).exec();
            if (employee) {
                employeeId = employee._id.toString();
            }
        }

        return {
            email: user.email,
            role: user.role,
            userId: user._id.toString(),
            shelterId: shelterId,
            employeeId: employeeId, // Include employeeId for staff users
        };
    }

    async login(loginDto: LoginDto) {
        const user = await this.validateUser(loginDto.email, loginDto.password);

        const payload = {
            email: user.email,
            role: user.role,
            userId: user.userId,
            shelterId: user.shelterId, // Include shelterId in token
            employeeId: user.employeeId, // Include employeeId for staff users
        };

        return {
            access_token: this.jwtService.sign(payload),
            user: {
                email: user.email,
                role: user.role,
                shelterId: user.shelterId,
            },
        };
    }
}

