import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiBody, ApiParam } from '@nestjs/swagger';
import { OrganisationsService } from './organisations.service';
import { CreateOrganisationDto } from './dto/create-organisation.dto';
import { UpdateOrganisationDto } from './dto/update-organisation.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { LogoService } from '../logo/logo.service';

@ApiTags('Organisations')
@ApiBearerAuth()
@Controller('organisations')
@UseGuards(JwtAuthGuard)
export class OrganisationsController {
    constructor(
        private readonly organisationsService: OrganisationsService,
        private readonly logoService: LogoService,
    ) { }

    @Post()
    @ApiOperation({ summary: 'Create a new organisation' })
    @ApiBody({ type: CreateOrganisationDto })
    @ApiResponse({ status: 201, description: 'Organisation created' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    create(@Body() createOrganisationDto: CreateOrganisationDto) {
        return this.organisationsService.create(createOrganisationDto);
    }

    @Get()
    @ApiOperation({ summary: 'List all organisations' })
    @ApiResponse({ status: 200, description: 'Array of organisations' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    findAll() {
        return this.organisationsService.findAll();
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get a single organisation by ID' })
    @ApiParam({ name: 'id', description: 'Organisation UUID' })
    @ApiResponse({ status: 200, description: 'Organisation object' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    findOne(@Param('id') id: string) {
        return this.organisationsService.findOne(id);
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Update an organisation' })
    @ApiParam({ name: 'id', description: 'Organisation UUID' })
    @ApiBody({ type: UpdateOrganisationDto })
    @ApiResponse({ status: 200, description: 'Organisation updated' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    update(@Param('id') id: string, @Body() updateOrganisationDto: UpdateOrganisationDto) {
        return this.organisationsService.update(id, updateOrganisationDto);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete an organisation' })
    @ApiParam({ name: 'id', description: 'Organisation UUID' })
    @ApiResponse({ status: 200, description: 'Organisation deleted' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    remove(@Param('id') id: string) {
        return this.organisationsService.remove(id);
    }

    @Post(':id/logo')
    @ApiOperation({ summary: 'Upload logo for an organisation (admin only)' })
    @ApiParam({ name: 'id', description: 'Organisation UUID' })
    @ApiBody({ schema: { properties: { file: { type: 'string', description: 'Base64 encoded image' } } } })
    @ApiResponse({ status: 201, description: 'Logo uploaded successfully' })
    async uploadLogo(@Param('id') id: string, @Body() body: { file: string }) {
        return this.logoService.uploadOrganisationLogo(id, body.file);
    }
}
