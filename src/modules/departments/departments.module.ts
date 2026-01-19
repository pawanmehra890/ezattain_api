import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { DepartmentsController } from './departments.controller';
import { DepartmentsService } from './departments.service';
import { DepartmentCronService } from './departments-cron.service';
import { Department, DepartmentSchema } from './entities/department.entity';
import { Shelter, ShelterSchema } from '../shelters/entities/shelter.entity';

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: Department.name, schema: DepartmentSchema },
            { name: Shelter.name, schema: ShelterSchema },
        ]),
        HttpModule.register({
            timeout: 5000,
            maxRedirects: 5,
        }),
    ],
    controllers: [DepartmentsController],
    providers: [DepartmentsService, DepartmentCronService],
    exports: [DepartmentsService],
})
export class DepartmentsModule { }
