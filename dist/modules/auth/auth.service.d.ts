import { JwtService } from '@nestjs/jwt';
import { Model } from 'mongoose';
import { AuthUserDocument } from './entities/auth-user.entity';
import { LoginDto } from './dto/login.dto';
export declare class AuthService {
    private userModel;
    private jwtService;
    constructor(userModel: Model<AuthUserDocument>, jwtService: JwtService);
    initializeAdmin(): Promise<void>;
    validateUser(email: string, password: string): Promise<any>;
    login(loginDto: LoginDto): Promise<{
        access_token: string;
        user: {
            email: any;
            role: any;
        };
    }>;
}
