import {
    Controller,
    Post,
    Get,
    Body,
    Param,
    Delete,
    Patch,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { ClientsService } from './clients.service';
import { CreateClientDto } from './dto/create-client.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';

@Controller('clients')
export class ClientsController {
    constructor(private readonly clientsService: ClientsService) { }

    @Post('upload-excel')
    @HttpCode(HttpStatus.OK)
    async uploadExcel(@Body() uploadExcelDto: UploadExcelDto) {
        return this.clientsService.uploadExcel(uploadExcelDto);
    }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    async create(@Body() createClientDto: CreateClientDto) {
        return this.clientsService.create(createClientDto);
    }

    @Get()
    async findAll() {
        return this.clientsService.findAll();
    }

    @Get('phone/:phone')
    async findByPhone(@Param('phone') phone: string) {
        return this.clientsService.findByPhone(phone);
    }

    @Patch(':id')
    async update(@Param('id') id: string, @Body() updateData: Partial<CreateClientDto>) {
        return this.clientsService.update(id, updateData);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    async remove(@Param('id') id: string) {
        return this.clientsService.remove(id);
    }
}

