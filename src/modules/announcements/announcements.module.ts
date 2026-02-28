import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AnnouncementsController } from './announcements.controller';
import { AnnouncementsService } from './announcements.service';
import { Announcement, AnnouncementSchema } from './entities/announcement.entity';
import { Shelter, ShelterSchema } from '../shelters/entities/shelter.entity';
import { StaffUser, StaffUserSchema } from '../users/entities/user.entity';
import { EmailModule } from '../email/email.module';

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: Announcement.name, schema: AnnouncementSchema },
            { name: Shelter.name, schema: ShelterSchema },
            { name: StaffUser.name, schema: StaffUserSchema },
        ]),
        EmailModule,
    ],
    controllers: [AnnouncementsController],
    providers: [AnnouncementsService],
    exports: [AnnouncementsService],
})
export class AnnouncementsModule { }
