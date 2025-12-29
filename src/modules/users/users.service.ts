import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { StaffUser, StaffUserDocument } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { BulkCreateUserDto } from './dto/bulk-create-user.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(StaffUser.name) private userModel: Model<StaffUserDocument>,
  ) {}

  // Create single user record
  async create(createUserDto: CreateUserDto): Promise<StaffUser> {
    const existing = await this.userModel.findOne({ id: createUserDto.id });
    if (existing) {
      const updated = await this.userModel.findByIdAndUpdate(existing._id, createUserDto, {
        new: true,
      });
      if (!updated) {
        throw new Error('Failed to update user record');
      }
      return updated;
    }
    return this.userModel.create(createUserDto);
  }

  // Bulk create user records
  async bulkCreate(bulkCreateDto: BulkCreateUserDto) {
    const results = {
      created: 0,
      updated: 0,
      errors: [] as string[],
    };

    for (const userData of bulkCreateDto.rows) {
      try {
        // Check if record with same ID already exists (duplicate check)
        const existing = await this.userModel.findOne({ id: userData.id });
        if (existing) {
          // Duplicate found - UPDATE existing record instead of creating new one
          await this.userModel.findByIdAndUpdate(existing._id, userData, {
            new: true,
          });
          results.updated++;
        } else {
          // New record - CREATE it
          await this.userModel.create(userData);
          results.created++;
        }
      } catch (error) {
        results.errors.push(`Error processing record ID ${userData.id}: ${error.message}`);
      }
    }

    return {
      message: 'User records processed successfully',
      results,
    };
  }

  // Get all users
  async findAll() {
    return this.userModel.find().sort({ name: 1 }).exec();
  }

  // Get user by ID
  async findById(id: number) {
    return this.userModel.findOne({ id }).exec();
  }

  // Get users by customer ID
  async findByCustomerId(customerId: number) {
    return this.userModel.find({ customerId }).sort({ name: 1 }).exec();
  }

  // Get users by department ID
  async findByDepartmentId(departmentId: number) {
    return this.userModel.find({ departmentId }).sort({ name: 1 }).exec();
  }

  // Get users by staff number
  async findByStaffNumber(staffNumber: string) {
    return this.userModel.find({ staffNumber }).sort({ name: 1 }).exec();
  }
}

