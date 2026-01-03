import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ClientsController } from './clients.controller';
import { ClientsService } from './clients.service';
import { Client, ClientSchema } from './entities/client.entity';
import { Shelter, ShelterSchema } from '../shelters/entities/shelter.entity';
import { Employee, EmployeeSchema } from '../employees/entities/employee.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Client.name, schema: ClientSchema },
      { name: Shelter.name, schema: ShelterSchema },
      { name: Employee.name, schema: EmployeeSchema },
    ]),
  ],
  controllers: [ClientsController],
  providers: [ClientsService],
  exports: [ClientsService],
})
export class ClientsModule {}

