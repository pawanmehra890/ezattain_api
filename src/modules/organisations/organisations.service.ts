import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Organisation, OrganisationDocument } from './entities/organisation.entity';
import { CreateOrganisationDto } from './dto/create-organisation.dto';
import { UpdateOrganisationDto } from './dto/update-organisation.dto';
import { LogoService } from '../logo/logo.service';

@Injectable()
export class OrganisationsService {
    private readonly logger = new Logger(OrganisationsService.name);

    constructor(
        @InjectModel(Organisation.name) private organisationModel: Model<OrganisationDocument>,
        private readonly logoService: LogoService,
    ) { }

    async create(createOrganisationDto: CreateOrganisationDto) {
        // Handle logo upload if provided as base64
        if (createOrganisationDto.logo && createOrganisationDto.logo.startsWith('data:')) {
            try {
                const logoUrl = await this.logoService.uploadImage(
                    createOrganisationDto.logo,
                    'organisations'
                );
                createOrganisationDto.logo = logoUrl;
            } catch (error) {
                this.logger.error(`Failed to upload organisation logo: ${error.message}`);
                // Proceed without logo or handle as needed - currently proceeding with original string (which might fail validation later if schema expects URL, or just save base64 which is bad)
                // Better to nullify or throw. For now, let's keep it but logging is done. 
                // Actually, if upload fails, we should probably throw to inform user.
                throw error;
            }
        }

        const organisation = new this.organisationModel(createOrganisationDto);
        return organisation.save();
    }

    async findAll() {
        return this.organisationModel.find({ isDeleted: false }).sort({ createdAt: -1 }).exec();
    }

    async findOne(id: string) {
        const organisation = await this.organisationModel.findById(id).exec();
        if (!organisation) {
            throw new NotFoundException(`Organisation with ID ${id} not found`);
        }
        return organisation;
    }

    async update(id: string, updateOrganisationDto: UpdateOrganisationDto) {
        // Handle logo upload if provided as base64
        if (updateOrganisationDto.logo && updateOrganisationDto.logo.startsWith('data:')) {
            try {
                const logoUrl = await this.logoService.uploadImage(
                    updateOrganisationDto.logo,
                    'organisations'
                );
                updateOrganisationDto.logo = logoUrl;
            } catch (error) {
                this.logger.error(`Failed to upload organisation logo: ${error.message}`);
                throw error;
            }
        }

        const updatedOrganisation = await this.organisationModel.findByIdAndUpdate(
            id,
            updateOrganisationDto,
            { new: true }
        ).exec();

        if (!updatedOrganisation) {
            throw new NotFoundException(`Organisation with ID ${id} not found`);
        }

        return updatedOrganisation;
    }

    async remove(id: string) {
        // Soft delete
        const result = await this.organisationModel.findByIdAndUpdate(
            id,
            { isDeleted: true, isActive: false },
            { new: true }
        ).exec();

        if (!result) {
            throw new NotFoundException(`Organisation with ID ${id} not found`);
        }

        return { message: 'Organisation deleted successfully' };
    }
}
