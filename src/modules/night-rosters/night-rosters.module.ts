import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { NightRostersController } from "./night-rosters.controller";
import { NightRostersService } from "./night-rosters.service";
import { NightRoster } from "./entities/night-roster.entity";
import { NightRosterDailyRoster } from "./entities/night-roster-daily-roster.entity";
import { Room } from "../rooms/entities/room.entity";
import { BedAssignmentHistory } from "../rooms/entities/bed-assignment-history.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { StaffUser } from "../users/entities/user.entity";

import { AuthUser } from "../auth/entities/auth-user.entity";
import { Employee } from "../employees/entities/employee.entity";
import { EmployeeFacility } from "../employees/entities/employee-facility.entity";
import { ClientPass } from "../passes/entities/client-pass.entity";
import { NightRosterClientCheck } from "./entities/night-roster-client-check.entity";
import { NightRosterEmployeeSelection } from "./entities/night-roster-employee-selection.entity";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      NightRoster,
      NightRosterDailyRoster,
      Room,
      BedAssignmentHistory,
      Shelter,
      StaffUser,
      AuthUser,
      Employee,
      EmployeeFacility,
      NightRosterEmployeeSelection,
      ClientPass,
      NightRosterClientCheck,
    ]),
  ],
  controllers: [NightRostersController],
  providers: [NightRostersService],
  exports: [NightRostersService],
})
export class NightRostersModule {}
