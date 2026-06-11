import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { NightRostersController } from "./night-rosters.controller";
import { NightRostersService } from "./night-rosters.service";
import { NightRoster } from "./entities/night-roster.entity";
import { NightRosterSnapshot } from "./entities/night-roster-snapshot.entity";
import { Room } from "../rooms/entities/room.entity";
import { BedAssignmentHistory } from "../rooms/entities/bed-assignment-history.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { StaffUser } from "../users/entities/user.entity";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      NightRoster,
      NightRosterSnapshot,
      Room,
      BedAssignmentHistory,
      Shelter,
      StaffUser,
    ]),
  ],
  controllers: [NightRostersController],
  providers: [NightRostersService],
  exports: [NightRostersService],
})
export class NightRostersModule { }
