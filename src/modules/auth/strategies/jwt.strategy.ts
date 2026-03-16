import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
    constructor(private configService: ConfigService) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: configService.get<string>('JWT_SECRET') || 'iugyftguhiuytfdrtfyguhijihugfhcdxguhiugyftdryutretyuftgxfchjgcfx',
        });
    }

    async validate(payload: any) {
        if (!payload.email || !payload.role) {
            throw new UnauthorizedException('Invalid token payload');
        }
        return {
            email: payload.email,
            role: payload.role,
            userId: payload.userId,
            shelterId: payload.shelterId,
            employeeId: payload.employeeId,
            customRole: payload.customRole, // Include customRole for team_member users
        };
    }
}

