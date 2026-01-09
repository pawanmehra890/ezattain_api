import { Injectable, Logger, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { Shelter, ShelterDocument } from './entities/shelter.entity';
import { CreateShelterDto } from './dto/create-shelter.dto';
import { UpdateShelterCredentialsDto } from './dto/update-shelter-credentials.dto';
import { AuthUser, AuthUserDocument } from '../auth/entities/auth-user.entity';
import { EmailService } from '../email/email.service';

@Injectable()
export class SheltersService {
  private readonly logger = new Logger(SheltersService.name);

  constructor(
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
    @InjectModel(AuthUser.name) private authUserModel: Model<AuthUserDocument>,
    private readonly emailService: EmailService,
  ) { }

  async create(createShelterDto: CreateShelterDto) {
    // If id is provided -> UPDATE existing shelter (upsert behavior on same API)
    if (createShelterDto.id) {
      const shelter = await this.shelterModel.findById(createShelterDto.id);
      if (!shelter) {
        throw new NotFoundException(`Shelter with ID ${createShelterDto.id} not found`);
      }

      // If code is being changed, ensure new code is unique
      if (createShelterDto.code && createShelterDto.code !== shelter.code) {
        const existingWithCode = await this.shelterModel.findOne({ code: createShelterDto.code });
        if (existingWithCode) {
          throw new ConflictException(`Shelter with code ${createShelterDto.code} already exists`);
        }
      }

      const updateData: Partial<Shelter> = {};
      if (createShelterDto.name !== undefined) updateData.name = createShelterDto.name;
      if (createShelterDto.code !== undefined) updateData.code = createShelterDto.code;
      if (createShelterDto.address !== undefined) updateData.address = createShelterDto.address;
      if (createShelterDto.city !== undefined) updateData.city = createShelterDto.city;
      if (createShelterDto.phone !== undefined) updateData.phone = createShelterDto.phone;
      if (createShelterDto.state !== undefined) updateData.state = createShelterDto.state;
      if (createShelterDto.token !== undefined) updateData.token = createShelterDto.token;
      if (createShelterDto.customerId !== undefined) updateData.customerId = createShelterDto.customerId;
      if (createShelterDto.isActive !== undefined) updateData.isActive = createShelterDto.isActive;

      const updatedShelter = await this.shelterModel
        .findByIdAndUpdate(createShelterDto.id, updateData, { new: true })
        .select('-password')
        .exec();

      if (!updatedShelter) {
        throw new NotFoundException(`Shelter with ID ${createShelterDto.id} not found after update`);
      }

      this.logger.log(
        `Shelter updated via create API: ${updatedShelter.name} (${updatedShelter.code}) - status: ${updatedShelter.isActive ? 'active' : 'inactive'
        }`,
      );

      return {
        message: 'Shelter updated successfully',
        shelter: updatedShelter,
      };
    }

    // No id -> CREATE new shelter
    // Validate required fields for creation
    if (!createShelterDto.name || !createShelterDto.code) {
      throw new BadRequestException('Name and code are required when creating a new shelter');
    }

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
      state: createShelterDto.state,
      token: createShelterDto.token,
      customerId: createShelterDto.customerId,
      role: 'shelter',
      isActive: createShelterDto.isActive ?? true,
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

    // Send email notifications (non-blocking)
    const isNewAccount = !shelter.email; // If shelter had no email before, it's a new account
    const shelterName = updatedShelter.name || 'Shelter';

    // If it's a new account (no previous email), send account created notification
    if (isNewAccount) {
      this.emailService.sendAccountCredentialsEmail(
        updateCredentialsDto.email,
        shelterName,
        updateCredentialsDto.email,
        updateCredentialsDto.password,
        'created',
        'shelter',
      ).catch(error => {
        this.logger.error(`Failed to send account creation email: ${error.message}`);
      });
    } else {
      // If email was changed, send account updated notification
      if (updateCredentialsDto.email !== shelter.email) {
        this.emailService.sendAccountCredentialsEmail(
          updateCredentialsDto.email,
          shelterName,
          updateCredentialsDto.email,
          updateCredentialsDto.password,
          'updated',
          'shelter',
        ).catch(error => {
          this.logger.error(`Failed to send account update email: ${error.message}`);
        });
      } else {
        // Only password was updated, send password update notification
        this.emailService.sendPasswordUpdateEmail(
          updateCredentialsDto.email,
          shelterName,
          updateCredentialsDto.email,
          updateCredentialsDto.password,
          'shelter',
        ).catch(error => {
          this.logger.error(`Failed to send password update email: ${error.message}`);
        });
      }
    }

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
    // Show ALL shelters including deleted ones (status will show "deleted" for deleted shelters)
    const shelters = await this.shelterModel
      .find({})
      .select('-password')
      .sort({ name: 1 })
      .lean()
      .exec();
    // Update status to "deleted" for deleted shelters
    return shelters.map(shelter => ({
      ...shelter,
      status: shelter.isDeleted ? 'deleted' : (shelter.isActive ? 'active' : 'inactive'),
    }));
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

  // Soft delete shelter (sets isActive to false)
  async softDelete(id: string) {
    const shelter = await this.shelterModel.findById(id);
    if (!shelter) {
      throw new NotFoundException(`Shelter with ID ${id} not found`);
    }

    // Soft delete: mark as deleted (and also set isActive to false so it cannot log in)
    const updatedShelter = await this.shelterModel
      .findByIdAndUpdate(
        id,
        { isDeleted: true, isActive: false },
        { new: true },
      )
      .select('-password')
      .exec();

    if (!updatedShelter) {
      throw new NotFoundException(`Shelter with ID ${id} not found after update`);
    }

    // Also deactivate auth users associated with this shelter
    await this.authUserModel.updateMany(
      { shelterId: id },
      { isActive: false }
    ).exec();

    this.logger.log(`Shelter soft deleted: ${updatedShelter.name} (${updatedShelter.code})`);

    return {
      message: 'Shelter deleted successfully (soft delete)',
      shelter: updatedShelter,
    };
  }
}

