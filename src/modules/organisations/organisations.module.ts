import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrganisationsService } from './organisations.service';
import { OrganisationsController } from './organisations.controller';
import { Organisation } from './entities/organisation.entity';
import { LogoModule } from '../logo/logo.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Organisation]),
    LogoModule,
  ],
  controllers: [OrganisationsController],
  providers: [OrganisationsService],
  exports: [OrganisationsService],
})
export class OrganisationsModule { }
