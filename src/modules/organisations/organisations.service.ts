import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Organisation } from './entities/organisation.entity';
import { CreateOrganisationDto } from './dto/create-organisation.dto';
import { UpdateOrganisationDto } from './dto/update-organisation.dto';
import { LogoService } from '../logo/logo.service';

@Injectable()
export class OrganisationsService {
    private readonly logger = new Logger(OrganisationsService.name);

    constructor(
        @InjectRepository(Organisation)
        private organisationRepo: Repository<Organisation>,
        private readonly logoService: LogoService,
    ) { }

    async create(createOrganisationDto: CreateOrganisationDto) {
        if (createOrganisationDto.logo && createOrganisationDto.logo.startsWith('data:')) {
            try {
                createOrganisationDto.logo = await this.logoService.uploadImage(createOrganisationDto.logo, 'organisations');
            } catch (error) {
                this.logger.error(`Failed to upload organisation logo: ${error.message}`);
                throw error;
            }
        }
        const organisation = this.organisationRepo.create(createOrganisationDto);
        return this.organisationRepo.save(organisation);
    }

    async findAll() {
        return this.organisationRepo.find({ where: { isDeleted: false }, order: { createdAt: 'DESC' } });
    }

    async findOne(id: string) {
        const organisation = await this.organisationRepo.findOne({ where: { id } });
        if (!organisation) throw new NotFoundException(`Organisation with ID ${id} not found`);
        return organisation;
    }

    async update(id: string, updateOrganisationDto: UpdateOrganisationDto) {
        if (updateOrganisationDto.logo && updateOrganisationDto.logo.startsWith('data:')) {
            try {
                updateOrganisationDto.logo = await this.logoService.uploadImage(updateOrganisationDto.logo, 'organisations');
            } catch (error) {
                this.logger.error(`Failed to upload organisation logo: ${error.message}`);
                throw error;
            }
        }
        const organisation = await this.organisationRepo.findOne({ where: { id } });
        if (!organisation) throw new NotFoundException(`Organisation with ID ${id} not found`);
        Object.assign(organisation, updateOrganisationDto);
        return this.organisationRepo.save(organisation);
    }

    async remove(id: string) {
        const organisation = await this.organisationRepo.findOne({ where: { id } });
        if (!organisation) throw new NotFoundException(`Organisation with ID ${id} not found`);
        organisation.isDeleted = true;
        organisation.isActive = false;
        await this.organisationRepo.save(organisation);
        return { message: 'Organisation deleted successfully' };
    }
}
