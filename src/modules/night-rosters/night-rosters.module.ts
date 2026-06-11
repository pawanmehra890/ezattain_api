import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { NightRostersController } from "./night-rosters.controller";
import { NightRostersService } from "./night-rosters.service";
import { NightRoster } from "./entities/night-roster.entity";
import { NightRosterSnapshot } from "./entities/night-roster-snapshot.entity";
import { Room } from "../rooms/entities/room.entity";
import { BedAssignmentHistory } from "../rooms/entities/bed-assignment-history.entity";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      NightRoster,
      NightRosterSnapshot,
      Room,
      BedAssignmentHistory,
    ]),
  ],
  controllers: [NightRostersController],
  providers: [NightRostersService],
  exports: [NightRostersService],
})
export class NightRostersModule { }
