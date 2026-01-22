import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards } from '@nestjs/common';
import { OrganisationsService } from './organisations.service';
import { CreateOrganisationDto } from './dto/create-organisation.dto';
import { UpdateOrganisationDto } from './dto/update-organisation.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@Controller('organisations')
@UseGuards(JwtAuthGuard)
export class OrganisationsController {
    constructor(private readonly organisationsService: OrganisationsService) { }

    @Post()
    create(@Body() createOrganisationDto: CreateOrganisationDto) {
        return this.organisationsService.create(createOrganisationDto);
    }

    @Get()
    findAll() {
        return this.organisationsService.findAll();
    }

    @Get(':id')
    findOne(@Param('id') id: string) {
        return this.organisationsService.findOne(id);
    }

    @Patch(':id')
    update(@Param('id') id: string, @Body() updateOrganisationDto: UpdateOrganisationDto) {
        return this.organisationsService.update(id, updateOrganisationDto);
    }

    @Delete(':id')
    remove(@Param('id') id: string) {
        return this.organisationsService.remove(id);
    }
}
