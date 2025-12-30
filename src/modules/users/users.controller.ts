import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersCronService } from './users-cron.service';
import { CreateUserDto } from './dto/create-user.dto';
import { BulkCreateUserDto } from './dto/bulk-create-user.dto';
import { AddUserDto } from './dto/add-user.dto';
import { RemoveUserDto } from './dto/remove-user.dto';

@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly usersCronService: UsersCronService,
  ) { }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  @Post('bulk')
  @HttpCode(HttpStatus.OK)
  async bulkCreate(@Body() bulkCreateDto: BulkCreateUserDto) {
    return this.usersService.bulkCreate(bulkCreateDto);
  }

  @Get()
  async findAll() {
    return this.usersService.findAll();
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    return this.usersService.findById(parseInt(id, 10));
  }

  @Get('customer/:customerId')
  async findByCustomerId(@Param('customerId') customerId: string) {
    return this.usersService.findByCustomerId(parseInt(customerId, 10));
  }

  @Get('department/:departmentId')
  async findByDepartmentId(@Param('departmentId') departmentId: string) {
    return this.usersService.findByDepartmentId(parseInt(departmentId, 10));
  }

  @Get('staff-number/:staffNumber')
  async findByStaffNumber(@Param('staffNumber') staffNumber: string) {
    return this.usersService.findByStaffNumber(staffNumber);
  }

  @Post('sync-now')
  @HttpCode(HttpStatus.OK)
  async syncNow() {
    await this.usersCronService.triggerSync();
    return { message: 'Sync triggered successfully' };
  }

  @Post('add')
  @HttpCode(HttpStatus.CREATED)
  async addUser(@Body() addUserDto: AddUserDto) {
    return this.usersService.addUser(addUserDto);
  }

  @Post('remove')
  @HttpCode(HttpStatus.OK)
  async removeUser(@Body() removeUserDto: RemoveUserDto) {
    return this.usersService.removeUser(removeUserDto);
  }
}

