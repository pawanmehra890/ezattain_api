import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { GeoController } from "./geo.controller";
import { GeoService } from "./geo.service";
import { Country } from "./entities/country.entity";
import { State } from "./entities/state.entity";

@Module({
  imports: [TypeOrmModule.forFeature([Country, State])],
  controllers: [GeoController],
  providers: [GeoService],
  exports: [GeoService],
})
export class GeoModule {}
