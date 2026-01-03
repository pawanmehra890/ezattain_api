import { Injectable, Logger, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { Shelter, ShelterDocument } from './entities/shelter.entity';
import { CreateShelterDto } from './dto/create-shelter.dto';
import { UpdateShelterCredentialsDto } from './dto/update-shelter-credentials.dto';
import { AuthUser, AuthUserDocument } from '../auth/entities/auth-user.entity';

@Injectable()
export class SheltersService {
  private readonly logger = new Logger(SheltersService.name);

  constructor(
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
    @InjectModel(AuthUser.name) private authUserModel: Model<AuthUserDocument>,
  ) {}

  async create(createShelterDto: CreateShelterDto) {
    // Check if shelter code already exists
    const existingShelter = await this.shelterModel.findOne({ code: createShelterDto.code });
    if (existingShelter) {
      throw new ConflictException(`Shelter with code ${createShelterDto.code} already exists`);
    }

    // Create shelter without email and password
    const shelter = await this.shelterModel.create({
      name: createShelterDto.name,
      code: createShelterDto.code,
      address: createShelterDto.address,
      city: createShelterDto.city,
      phone: createShelterDto.phone,
      role: 'shelter',
      isActive: true,
    });

    this.logger.log(`Shelter created: ${createShelterDto.name} (${createShelterDto.code})`);

    return {
      message: 'Shelter created successfully. Use update credentials API to set email and password.',
      shelter: shelter.toObject(),
    };
  }

  async updateCredentials(id: string, updateCredentialsDto: UpdateShelterCredentialsDto) {
    // Find shelter
    const shelter = await this.shelterModel.findById(id);
    if (!shelter) {
      throw new NotFoundException(`Shelter with ID ${id} not found`);
    }

    // Check if email already exists in auth users (if different from current)
    if (shelter.email !== updateCredentialsDto.email) {
      const existingUser = await this.authUserModel.findOne({ email: updateCredentialsDto.email });
      if (existingUser) {
        throw new ConflictException(`User with email ${updateCredentialsDto.email} already exists`);
      }
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(updateCredentialsDto.password, 10);

    // Check if auth user already exists for this shelter
    let authUser;
    if (shelter.email) {
      // Update existing auth user
      authUser = await this.authUserModel.findOneAndUpdate(
        { email: shelter.email },
        {
          email: updateCredentialsDto.email,
          password: hashedPassword,
          role: 'shelter',
          isActive: true,
          shelterId: id, // Set shelterId in auth user
        },
        { new: true, upsert: true }
      );
      this.logger.log(`Auth user updated for shelter: ${updateCredentialsDto.email}`);
    } else {
      // Create new auth user
      authUser = await this.authUserModel.create({
        email: updateCredentialsDto.email,
        password: hashedPassword,
        role: 'shelter',
        isActive: true,
        shelterId: id, // Set shelterId in auth user
      });
      this.logger.log(`Auth user created for shelter: ${updateCredentialsDto.email}`);
    }

    // Update shelter with email and password
    const updatedShelter = await this.shelterModel.findByIdAndUpdate(
      id,
      {
        email: updateCredentialsDto.email,
        password: hashedPassword,
      },
      { new: true }
    );

    if (!updatedShelter) {
      throw new NotFoundException(`Shelter with ID ${id} not found after update`);
    }

    this.logger.log(`Shelter credentials updated: ${updateCredentialsDto.email}`);

    // Return shelter without password
    const { password, ...shelterWithoutPassword } = updatedShelter.toObject();

    return {
      message: 'Shelter credentials updated successfully',
      shelter: shelterWithoutPassword,
      authUser: {
        email: authUser.email,
        role: authUser.role,
        isActive: authUser.isActive,
      },
    };
  }

  async findAll() {
    const shelters = await this.shelterModel.find().select('-password').sort({ name: 1 }).exec();
    return shelters;
  }

  async findOne(id: string) {
    const shelter = await this.shelterModel.findById(id).select('-password').exec();
    return shelter;
  }

  async findByCode(code: string) {
    const shelter = await this.shelterModel.findOne({ code }).select('-password').exec();
    return shelter;
  }

  async findByEmail(email: string) {
    const shelter = await this.shelterModel.findOne({ email }).select('-password').exec();
    return shelter;
  }
}

