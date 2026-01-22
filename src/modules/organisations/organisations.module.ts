import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OrganisationsService } from './organisations.service';
import { OrganisationsController } from './organisations.controller';
import { Organisation, OrganisationSchema } from './entities/organisation.entity';
import { LogoModule } from '../logo/logo.module';

@Module({
    imports: [
        MongooseModule.forFeature([{ name: Organisation.name, schema: OrganisationSchema }]),
        LogoModule,
    ],
    controllers: [OrganisationsController],
    providers: [OrganisationsService],
    exports: [OrganisationsService],
})
export class OrganisationsModule { }
