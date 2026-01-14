import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { AuthUser, AuthUserDocument } from './entities/auth-user.entity';
import { LoginDto } from './dto/login.dto';
import { UpdateAdminPasswordDto } from './dto/update-admin-password.dto';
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
            throw new UnauthorizedException('Your account is deleted or inactive');
        }

        let shelterId: string | undefined = user.shelterId;
        let employeeId: string | undefined = undefined;
        let shelterCode: string | undefined = undefined;
        let shelter: ShelterDocument | null = null;

        // If shelterId is not in auth user, try to find it from shelter or employee
        if (!shelterId) {
            if (user.role === 'shelter') {
                // Find shelter by email
                shelter = await this.shelterModel.findOne({ email: user.email }).exec();
                if (shelter) {
                    shelterId = shelter._id.toString();
                    shelterCode = shelter.code; // Get shelter code
                    // Update auth user with shelterId
                    await this.userModel.findByIdAndUpdate(user._id, { shelterId }).exec();
                }
            } else if (user.role === 'staff') {
                // Find employee by email (exclude soft-deleted)
                const employee = await this.employeeModel.findOne({ 
                    email: user.email,
                    isDeleted: { $ne: true }
                }).exec();
                if (employee) {
                    // Check if employee is active
                    if (!employee.isActive) {
                        throw new UnauthorizedException('Your account is deleted or inactive');
                    }
                    shelterId = employee.shelterId.toString();
                    employeeId = employee._id.toString(); // Get employee ID
                    // Update auth user with shelterId
                    await this.userModel.findByIdAndUpdate(user._id, { shelterId }).exec();
                    // Get shelter to check if it's active and get shelter code
                    if (shelterId) {
                        shelter = await this.shelterModel.findById(shelterId).exec();
                        if (shelter) {
                            shelterCode = shelter.code; // Get shelter code for staff user
                        }
                    }
                } else {
                    throw new UnauthorizedException('Your account is deleted or inactive');
                }
            }
        } else {
            // Get shelter to check if it's active
            shelter = await this.shelterModel.findById(shelterId).exec();

            // Get shelter code for both shelter and staff users
            if (shelter) {
                shelterCode = shelter.code;
            }

            if (user.role === 'staff') {
                // If shelterId exists, still get employeeId (exclude soft-deleted)
                const employee = await this.employeeModel.findOne({ 
                    email: user.email,
                    isDeleted: { $ne: true }
                }).exec();
                if (employee) {
                    // Check if employee is active
                    if (!employee.isActive) {
                        throw new UnauthorizedException('Your account is deleted or inactive');
                    }
                    employeeId = employee._id.toString();
                } else {
                    throw new UnauthorizedException('Your account is deleted or inactive');
                }
            }
        }

        // Check if shelter exists and is active / not deleted (for both shelter and staff users)
        if (shelterId && shelter) {
            if (!shelter.isActive || (shelter as any).isDeleted) {
                throw new UnauthorizedException('Your account is deleted or inactive');
            }
        } else if (user.role === 'shelter' || user.role === 'staff') {
            // If shelter user or staff but no shelter found, deny access
            throw new UnauthorizedException('Your account is deleted or inactive');
        }

        return {
            email: user.email,
            role: user.role,
            userId: user._id.toString(),
            shelterId: shelterId,
            employeeId: employeeId, // Include employeeId for staff users
            shelterCode: shelterCode, // Include shelterCode for shelter and staff users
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
                shelterCode: user.shelterCode, // Include shelterCode for shelter and staff users
            },
        };
    }

    // Get admin data (admin only)
    async getAdminData(email: string) {
        const user = await this.userModel.findOne({ email, role: 'admin' }).exec();
        if (!user) {
            throw new UnauthorizedException('Admin user not found');
        }

        if (!user.isActive) {
            throw new UnauthorizedException('Admin account is inactive');
        }

        return {
            email: user.email,
            role: user.role,
            userId: user._id.toString(),
            isActive: user.isActive,
            createdAt: (user as any).createdAt,
            updatedAt: (user as any).updatedAt,
        };
    }

    // Update admin password (admin only)
    async updateAdminPassword(email: string, updatePasswordDto: UpdateAdminPasswordDto) {
        const user = await this.userModel.findOne({ email, role: 'admin' }).exec();
        if (!user) {
            throw new UnauthorizedException('Admin user not found');
        }

        if (!user.isActive) {
            throw new UnauthorizedException('Admin account is inactive');
        }

        // Hash the new password
        const hashedPassword = await bcrypt.hash(updatePasswordDto.password, 10);

        // Update password
        user.password = hashedPassword;
        await user.save();

        return {
            message: 'Password updated successfully',
            email: user.email,
        };
    }
}

