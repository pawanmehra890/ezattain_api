import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NightRostersController } from './night-rosters.controller';
import { NightRostersService } from './night-rosters.service';
import { NightRoster } from './entities/night-roster.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([NightRoster]),
  ],
  controllers: [NightRostersController],
  providers: [NightRostersService],
  exports: [NightRostersService],
})
export class NightRostersModule {}
