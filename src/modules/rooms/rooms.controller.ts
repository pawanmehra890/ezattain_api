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
import { RoomsService } from './rooms.service';
import { CreateRoomDto } from './dto/create-room.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';

@Controller('rooms')
export class RoomsController {
    constructor(private readonly roomsService: RoomsService) { }

    @Post('upload-excel')
    @HttpCode(HttpStatus.OK)
    async uploadExcel(@Body() uploadExcelDto: UploadExcelDto) {
        return this.roomsService.uploadExcel(uploadExcelDto);
    }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    async create(@Body() createRoomDto: CreateRoomDto) {
        return this.roomsService.create(createRoomDto);
    }

    @Get()
    async findAll() {
        return this.roomsService.findAll();
    }

    @Get('room-number/:roomNumber')
    async findByRoomNumber(@Param('roomNumber') roomNumber: string) {
        return this.roomsService.findByRoomNumber(roomNumber);
    }

    @Patch(':id')
    async update(@Param('id') id: string, @Body() updateData: Partial<CreateRoomDto>) {
        return this.roomsService.update(id, updateData);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.OK)
    async remove(@Param('id') id: string) {
        return this.roomsService.remove(id);
    }
}

