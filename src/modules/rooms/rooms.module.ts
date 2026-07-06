import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { RoomsController } from "./rooms.controller";
import { RoomsService } from "./rooms.service";
import { Room } from "./entities/room.entity";
import { Client } from "../users/entities/client.entity";
import { BedAssignmentHistory } from "./entities/bed-assignment-history.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { MemberPlansModule } from "../member-plans/member-plans.module";
import { StaffFacilityScopeModule } from "../../common/staff-facility-scope.module";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Room,
      Client,
      BedAssignmentHistory,
      Client,
      Shelter,
    ]),
    MemberPlansModule,
    StaffFacilityScopeModule,
  ],
  controllers: [RoomsController],
  providers: [RoomsService],
  exports: [RoomsService],
})
export class RoomsModule { }
