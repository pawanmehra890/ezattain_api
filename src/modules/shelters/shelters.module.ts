import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SheltersController } from './shelters.controller';
import { SheltersService } from './shelters.service';
import { Shelter, ShelterSchema } from './entities/shelter.entity';
import { AuthUser, AuthUserSchema } from '../auth/entities/auth-user.entity';
import { AuthModule } from '../auth/auth.module';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Shelter.name, schema: ShelterSchema },
      { name: AuthUser.name, schema: AuthUserSchema },
    ]),
    AuthModule,
    EmailModule,
  ],
  controllers: [SheltersController],
  providers: [SheltersService],
  exports: [SheltersService],
})
export class SheltersModule {}

