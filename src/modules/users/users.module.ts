import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { UsersCronService } from './users-cron.service';
import { StaffUser, StaffUserSchema } from './entities/user.entity';
import { Shelter, ShelterSchema } from '../shelters/entities/shelter.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: StaffUser.name, schema: StaffUserSchema },
      { name: Shelter.name, schema: ShelterSchema },
    ]),
    HttpModule.register({
      timeout: 5000,
      maxRedirects: 5,
    }),
  ],
  controllers: [UsersController],
  providers: [UsersService, UsersCronService],
  exports: [UsersService],
})
export class UsersModule { }

