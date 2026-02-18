import { Injectable, Logger, ConflictException, NotFoundException, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { Facility, FacilityDocument } from './entities/facility.entity';
import { CreateFacilityDto } from './dto/create-facility.dto';
import { UpdateFacilityCredentialsDto } from './dto/update-facility-credentials.dto';
import { UpdateFacilityProfileDto } from './dto/update-facility-profile.dto';
import { AuthUser, AuthUserDocument } from '../auth/entities/auth-user.entity';
import { EmailService } from '../email/email.service';

@Injectable()
export class FacilitiesService {
  private readonly logger = new Logger(FacilitiesService.name);

  constructor(
    @InjectModel(Facility.name) private facilityModel: Model<FacilityDocument>,
    @InjectModel(AuthUser.name) private authUserModel: Model<AuthUserDocument>,
    private readonly emailService: EmailService,
  ) {
    // Fix email index to be sparse (allows multiple null/undefined values)
    this.fixEmailIndex().catch(error => {
      this.logger.warn(`Failed to fix email index: ${error.message}`);
    });
  }

  /**
   * One-time migration: ensure the email index is sparse so that multiple facilities
   * can exist without an email address (only the email_1 index needs this migration;
   * dhsid and email are already declared sparse via @Prop in the schema decorator,
   * and phone must NOT have a unique constraint since duplicate phone values can exist).
   */
  private async fixEmailIndex() {
    try {
      // Drop the non-sparse email_1 index if it exists, then let Mongoose
      // recreate it as sparse+unique via the schema @Prop definition on next sync.
      try {
        await this.facilityModel.collection.dropIndex('email_1');
        this.logger.log('Dropped existing email index');
      } catch (error: any) {
        if (error.code !== 27) { // 27 = IndexNotFound — already gone, nothing to do
          this.logger.warn(`Error dropping email index: ${error.message}`);
        }
      }

      // Drop any stale phone_1 unique index that may have been created previously.
      // Phone is NOT unique across facilities (duplicates legitimately exist in the DB).
      try {
        await this.facilityModel.collection.dropIndex('phone_1');
        this.logger.log('Dropped stale phone_1 unique index');
      } catch (error: any) {
        if (error.code !== 27) {
          this.logger.warn(`Error dropping phone index: ${error.message}`);
        }
      }
    } catch (error: any) {
      this.logger.error(`Error fixing indexes: ${error.message}`);
      // Don't throw — allow service to continue even if index migration fails
    }
  }

  async create(createFacilityDto: CreateFacilityDto) {
    try {
      this.logger.log(`[CREATE SHELTER] Starting - Request data: ${JSON.stringify(createFacilityDto)}`);

      // If id is provided -> UPDATE existing facility (upsert behavior on same API)
      if (createFacilityDto.id) {
        this.logger.log(`[CREATE SHELTER] Update mode - ID: ${createFacilityDto.id}`);

        try {
          const facility = await this.facilityModel.findById(createFacilityDto.id);
          if (!facility) {
            this.logger.error(`[CREATE SHELTER] Facility not found with ID: ${createFacilityDto.id}`);
            throw new NotFoundException(`Facility with ID ${createFacilityDto.id} not found`);
          }

          this.logger.log(`[CREATE SHELTER] Found existing facility: ${facility.name} (${facility.code})`);

          // If code is being changed, ensure new code is unique
          if (createFacilityDto.code && createFacilityDto.code !== facility.code) {
            this.logger.log(`[CREATE SHELTER] Checking code uniqueness: ${createFacilityDto.code}`);
            const existingWithCode = await this.facilityModel.findOne({ code: createFacilityDto.code });
            if (existingWithCode) {
              this.logger.error(`[CREATE SHELTER] Code already exists: ${createFacilityDto.code}`);
              throw new ConflictException(`Facility with code ${createFacilityDto.code} already exists`);
            }
          }

          // If phone is being changed, ensure new phone is unique
          if (createFacilityDto.phone && createFacilityDto.phone !== facility.phone) {
            this.logger.log(`[CREATE SHELTER] Checking phone uniqueness: ${createFacilityDto.phone}`);
            const existingWithPhone = await this.facilityModel.findOne({ phone: createFacilityDto.phone });
            if (existingWithPhone) {
              this.logger.error(`[CREATE SHELTER] Phone already exists: ${createFacilityDto.phone}`);
              throw new ConflictException(`Facility with phone number ${createFacilityDto.phone} already exists`);
            }
          }

          // If dhsid is being changed, ensure new dhsid is unique
          if (createFacilityDto.dhsid && createFacilityDto.dhsid !== facility.dhsid) {
            this.logger.log(`[CREATE SHELTER] Checking dhsid uniqueness: ${createFacilityDto.dhsid}`);
            const existingWithDhsid = await this.facilityModel.findOne({ dhsid: createFacilityDto.dhsid });
            if (existingWithDhsid) {
              this.logger.error(`[CREATE SHELTER] DHSID already exists: ${createFacilityDto.dhsid}`);
              throw new ConflictException(`Facility with DHSID ${createFacilityDto.dhsid} already exists`);
            }
          }

          const updateData: Partial<Facility> = {};
          if (createFacilityDto.name !== undefined) updateData.name = createFacilityDto.name;
          if (createFacilityDto.code !== undefined) updateData.code = createFacilityDto.code;
          if (createFacilityDto.address !== undefined) updateData.address = createFacilityDto.address;
          if (createFacilityDto.city !== undefined) updateData.city = createFacilityDto.city;
          if (createFacilityDto.phone !== undefined) updateData.phone = createFacilityDto.phone;
          if (createFacilityDto.state !== undefined) updateData.state = createFacilityDto.state;
          if (createFacilityDto.token !== undefined) updateData.token = createFacilityDto.token;
          if (createFacilityDto.customerId !== undefined) updateData.customerId = createFacilityDto.customerId;
          if (createFacilityDto.isActive !== undefined) updateData.isActive = createFacilityDto.isActive;
          if (createFacilityDto.dhsid !== undefined) updateData.dhsid = createFacilityDto.dhsid;
          if (createFacilityDto.zipCode !== undefined) updateData.zipCode = createFacilityDto.zipCode;
          if (createFacilityDto.billingEmail !== undefined) updateData.billingEmail = createFacilityDto.billingEmail;
          if (createFacilityDto.organisationId !== undefined) updateData.organisationId = createFacilityDto.organisationId;

          this.logger.log(`[CREATE SHELTER] Update data: ${JSON.stringify(updateData)}`);

          const updatedFacility = await this.facilityModel
            .findByIdAndUpdate(createFacilityDto.id, updateData, { new: true })
            .select('-password')
            .exec();

          if (!updatedFacility) {
            this.logger.error(`[CREATE SHELTER] Facility not found after update: ${createFacilityDto.id}`);
            throw new NotFoundException(`Facility with ID ${createFacilityDto.id} not found after update`);
          }

          this.logger.log(
            `[CREATE SHELTER] Facility updated successfully: ${updatedFacility.name} (${updatedFacility.code}) - status: ${updatedFacility.isActive ? 'active' : 'inactive'}`,
          );

          return {
            message: 'Facility updated successfully',
            facility: updatedFacility,
          };
        } catch (error) {
          this.logger.error(`[CREATE SHELTER] Error in update mode: ${error.message}`, error.stack);
          throw error;
        }
      }

      // No id -> CREATE new facility
      this.logger.log(`[CREATE SHELTER] Create mode - Name: ${createFacilityDto.name}, Code: ${createFacilityDto.code}`);

      // Validate required fields for creation
      if (!createFacilityDto.name || !createFacilityDto.code) {
        this.logger.error(`[CREATE SHELTER] Missing required fields - name: ${createFacilityDto.name}, code: ${createFacilityDto.code}`);
        throw new BadRequestException('Name and code are required when creating a new facility');
      }

      // Check if facility code already exists
      this.logger.log(`[CREATE SHELTER] Checking if code exists: ${createFacilityDto.code}`);
      const existingFacility = await this.facilityModel.findOne({ code: createFacilityDto.code });
      if (existingFacility) {
        this.logger.error(`[CREATE SHELTER] Code already exists: ${createFacilityDto.code}`);
        throw new ConflictException(`Facility with code ${createFacilityDto.code} already exists`);
      }

      // Check if phone number already exists (if provided)
      if (createFacilityDto.phone) {
        this.logger.log(`[CREATE SHELTER] Checking if phone exists: ${createFacilityDto.phone}`);
        const existingFacilityWithPhone = await this.facilityModel.findOne({ phone: createFacilityDto.phone });
        if (existingFacilityWithPhone) {
          this.logger.error(`[CREATE SHELTER] Phone already exists: ${createFacilityDto.phone}`);
          throw new ConflictException(`Facility with phone number ${createFacilityDto.phone} already exists`);
        }
      }

      // Check if dhsid already exists (if provided)
      if (createFacilityDto.dhsid) {
        this.logger.log(`[CREATE SHELTER] Checking if dhsid exists: ${createFacilityDto.dhsid}`);
        const existingFacilityWithDhsid = await this.facilityModel.findOne({ dhsid: createFacilityDto.dhsid });
        if (existingFacilityWithDhsid) {
          this.logger.error(`[CREATE SHELTER] DHSID already exists: ${createFacilityDto.dhsid}`);
          throw new ConflictException(`Facility with DHSID ${createFacilityDto.dhsid} already exists`);
        }
      }

      // Create facility without email and password
      this.logger.log(`[CREATE SHELTER] Creating facility in database...`);
      const facilityData: any = {
        name: createFacilityDto.name,
        code: createFacilityDto.code,
        role: 'facility',
        isActive: createFacilityDto.isActive ?? true,
      };

      // Only include optional fields if they are provided (not null/undefined)
      if (createFacilityDto.address !== undefined && createFacilityDto.address !== null) {
        facilityData.address = createFacilityDto.address;
      }
      if (createFacilityDto.city !== undefined && createFacilityDto.city !== null) {
        facilityData.city = createFacilityDto.city;
      }
      if (createFacilityDto.phone !== undefined && createFacilityDto.phone !== null) {
        facilityData.phone = createFacilityDto.phone;
      }
      if (createFacilityDto.state !== undefined && createFacilityDto.state !== null) {
        facilityData.state = createFacilityDto.state;
      }
      if (createFacilityDto.token !== undefined && createFacilityDto.token !== null) {
        facilityData.token = createFacilityDto.token;
      }
      if (createFacilityDto.customerId !== undefined && createFacilityDto.customerId !== null) {
        facilityData.customerId = createFacilityDto.customerId;
      }
      if (createFacilityDto.dhsid !== undefined && createFacilityDto.dhsid !== null) {
        facilityData.dhsid = createFacilityDto.dhsid;
      }
      if (createFacilityDto.zipCode !== undefined && createFacilityDto.zipCode !== null) {
        facilityData.zipCode = createFacilityDto.zipCode;
      }
      if (createFacilityDto.billingEmail !== undefined && createFacilityDto.billingEmail !== null) {
        facilityData.billingEmail = createFacilityDto.billingEmail;
      }
      if (createFacilityDto.organisationId !== undefined && createFacilityDto.organisationId !== null) {
        facilityData.organisationId = createFacilityDto.organisationId;
      }

      // Don't include email field at all when creating (not null, not undefined)
      // This allows the sparse unique index to work correctly - multiple documents without email are allowed
      // Only include email if it's explicitly provided (which shouldn't happen during creation)

      this.logger.log(`[CREATE SHELTER] Facility data to create: ${JSON.stringify(facilityData)}`);

      const facility = await this.facilityModel.create(facilityData);

      // Model.create returns an array when passed an array, or a single document when passed an object
      // Since we're passing a single object, we need to ensure we get the first element if it's an array
      const facilityDoc = Array.isArray(facility) ? facility[0] : facility;

      this.logger.log(`[CREATE SHELTER] Facility created successfully: ${facilityDoc.name} (${facilityDoc.code}) - ID: ${facilityDoc._id}`);

      return {
        message: 'Facility created successfully. Use update credentials API to set email and password.',
        facility: facilityDoc.toObject(),
      };
    } catch (error) {
      // Log the full error details
      this.logger.error(`[CREATE SHELTER] ERROR: ${error.message}`, error.stack);
      this.logger.error(`[CREATE SHELTER] Error name: ${error.name}`);
      this.logger.error(`[CREATE SHELTER] Error constructor: ${error.constructor?.name}`);

      // If it's already a known exception, re-throw it
      if (error instanceof NotFoundException ||
        error instanceof ConflictException ||
        error instanceof BadRequestException) {
        throw error;
      }

      // For unknown errors, log and throw as internal server error
      this.logger.error(`[CREATE SHELTER] Unexpected error type: ${typeof error}`);
      throw error;
    }
  }

  async updateCredentials(id: string, updateCredentialsDto: UpdateFacilityCredentialsDto) {
    // Find facility
    const facility = await this.facilityModel.findById(id);
    if (!facility) {
      throw new NotFoundException(`Facility with ID ${id} not found`);
    }

    // Check if email already exists in auth users (if different from current)
    if (facility.email !== updateCredentialsDto.email) {
      const existingUser = await this.authUserModel.findOne({ email: updateCredentialsDto.email });
      if (existingUser) {
        throw new ConflictException(`User with email ${updateCredentialsDto.email} already exists`);
      }
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(updateCredentialsDto.password, 10);

    // Check if auth user already exists for this facility
    let authUser;
    if (facility.email) {
      // Update existing auth user
      authUser = await this.authUserModel.findOneAndUpdate(
        { email: facility.email },
        {
          email: updateCredentialsDto.email,
          password: hashedPassword,
          role: 'facility',
          isActive: true,
          facilityId: id, // Set facilityId in auth user
        },
        { new: true, upsert: true }
      );
      this.logger.log(`Auth user updated for facility: ${updateCredentialsDto.email}`);
    } else {
      // Create new auth user
      authUser = await this.authUserModel.create({
        email: updateCredentialsDto.email,
        password: hashedPassword,
        role: 'facility',
        isActive: true,
        facilityId: id, // Set facilityId in auth user
      });
      this.logger.log(`Auth user created for facility: ${updateCredentialsDto.email}`);
    }

    // Update facility with email and password
    const updatedFacility = await this.facilityModel.findByIdAndUpdate(
      id,
      {
        email: updateCredentialsDto.email,
        password: hashedPassword,
      },
      { new: true }
    );

    if (!updatedFacility) {
      throw new NotFoundException(`Facility with ID ${id} not found after update`);
    }

    this.logger.log(`Facility credentials updated: ${updateCredentialsDto.email}`);

    // Return facility without password
    const { password, ...facilityWithoutPassword } = updatedFacility.toObject();

    // Send email notifications (non-blocking)
    const isNewAccount = !facility.email; // If facility had no email before, it's a new account
    const facilityName = updatedFacility.name || 'Facility';

    // If it's a new account (no previous email), send account created notification
    if (isNewAccount) {
      this.emailService.sendAccountCredentialsEmail(
        updateCredentialsDto.email,
        facilityName,
        updateCredentialsDto.email,
        updateCredentialsDto.password,
        'created',
        'facility',
      ).catch(error => {
        this.logger.error(`Failed to send account creation email: ${error.message}`);
      });
    } else {
      // If email was changed, send account updated notification
      if (updateCredentialsDto.email !== facility.email) {
        this.emailService.sendAccountCredentialsEmail(
          updateCredentialsDto.email,
          facilityName,
          updateCredentialsDto.email,
          updateCredentialsDto.password,
          'updated',
          'facility',
        ).catch(error => {
          this.logger.error(`Failed to send account update email: ${error.message}`);
        });
      } else {
        // Only password was updated, send password update notification
        this.emailService.sendPasswordUpdateEmail(
          updateCredentialsDto.email,
          facilityName,
          updateCredentialsDto.email,
          updateCredentialsDto.password,
          'facility',
        ).catch(error => {
          this.logger.error(`Failed to send password update email: ${error.message}`);
        });
      }
    }

    return {
      message: 'Facility credentials updated successfully',
      facility: facilityWithoutPassword,
      authUser: {
        email: authUser.email,
        role: authUser.role,
        isActive: authUser.isActive,
      },
    };
  }

  async findAll() {
    // Show ALL facilities including deleted ones (status will show "deleted" for deleted facilities)
    // Sort by createdAt descending to show latest first
    const facilities = await this.facilityModel
      .find({})
      .select('-password')
      .sort({ createdAt: -1 }) // Latest first (descending order)
      .lean()
      .exec();
    // Update status to "deleted" for deleted facilities
    return facilities.map(facility => ({
      ...facility,
      status: facility.isDeleted ? 'deleted' : (facility.isActive ? 'active' : 'inactive'),
    }));
  }

  async findOne(id: string) {
    const facility = await this.facilityModel.findById(id).select('-password').lean().exec();
    if (!facility) {
      return null;
    }
    // Return with status field to match findAll format
    return {
      ...facility,
      status: facility.isDeleted ? 'deleted' : (facility.isActive ? 'active' : 'inactive'),
    };
  }

  async findByCode(code: string) {
    const facility = await this.facilityModel.findOne({ code }).select('-password').exec();
    return facility;
  }

  async findByEmail(email: string) {
    const facility = await this.facilityModel.findOne({ email }).select('-password').exec();
    return facility;
  }

  // Get facility data by email (for "me" endpoint)
  async getFacilityData(email: string) {
    const facility = await this.facilityModel
      .findOne({ email, role: 'facility' })
      .select('-password')
      .populate('organisationId', 'name isActive')
      .lean()
      .exec();
    if (!facility) {
      throw new NotFoundException('Facility not found');
    }
    if (!facility.isActive || (facility as any).isDeleted) {
      throw new BadRequestException('Facility account is inactive or deleted');
    }
    const organisation = facility.organisationId as any;
    return {
      ...facility,
      organisationName: organisation?.name ?? null,
    };
  }

  // Update facility profile (including password)
  async updateFacilityProfile(email: string, updateProfileDto: UpdateFacilityProfileDto) {
    const facility = await this.facilityModel.findOne({ email, role: 'facility' }).exec();
    if (!facility) {
      throw new NotFoundException('Facility not found');
    }
    if (!facility.isActive || facility.isDeleted) {
      throw new BadRequestException('Facility account is inactive or deleted');
    }

    // Check if email is being updated and if it already exists
    if (updateProfileDto.email && updateProfileDto.email !== facility.email) {
      const existingFacility = await this.facilityModel.findOne({
        email: updateProfileDto.email,
        _id: { $ne: facility._id }
      });
      if (existingFacility) {
        throw new ConflictException(`Facility with email ${updateProfileDto.email} already exists`);
      }

      // Check auth users
      const existingAuthUser = await this.authUserModel.findOne({ email: updateProfileDto.email });
      if (existingAuthUser) {
        throw new ConflictException(`User with email ${updateProfileDto.email} already exists`);
      }
    }

    // Check if dhsid is being updated and if it already exists
    if (updateProfileDto.dhsid && updateProfileDto.dhsid !== facility.dhsid) {
      const existingFacility = await this.facilityModel.findOne({
        dhsid: updateProfileDto.dhsid,
        _id: { $ne: facility._id }
      });
      if (existingFacility) {
        throw new ConflictException(`Facility with dhsid ${updateProfileDto.dhsid} already exists`);
      }
    }

    // Prepare update data
    const updateData: any = {};
    if (updateProfileDto.name !== undefined) updateData.name = updateProfileDto.name;
    if (updateProfileDto.address !== undefined) updateData.address = updateProfileDto.address;
    if (updateProfileDto.city !== undefined) updateData.city = updateProfileDto.city;
    if (updateProfileDto.phone !== undefined) updateData.phone = updateProfileDto.phone;
    if (updateProfileDto.state !== undefined) updateData.state = updateProfileDto.state;
    if (updateProfileDto.zipCode !== undefined) updateData.zipCode = updateProfileDto.zipCode;
    if (updateProfileDto.email !== undefined) updateData.email = updateProfileDto.email;
    if (updateProfileDto.billingEmail !== undefined) updateData.billingEmail = updateProfileDto.billingEmail;
    if (updateProfileDto.token !== undefined) updateData.token = updateProfileDto.token;
    if (updateProfileDto.customerId !== undefined) updateData.customerId = updateProfileDto.customerId;
    if (updateProfileDto.dhsid !== undefined) updateData.dhsid = updateProfileDto.dhsid;
    if (updateProfileDto.organisationId !== undefined) updateData.organisationId = updateProfileDto.organisationId;
    if (updateProfileDto.profileLogo !== undefined) updateData.profileLogo = updateProfileDto.profileLogo;
    if (updateProfileDto.fromEmail !== undefined) updateData.fromEmail = updateProfileDto.fromEmail;
    if (updateProfileDto.fromName !== undefined) updateData.fromName = updateProfileDto.fromName;

    // Handle password update (also update auth user)
    if (updateProfileDto.password) {
      // Verify current password is provided and correct
      if (!updateProfileDto.currentPassword) {
        throw new BadRequestException('Current password is required when updating password');
      }

      // Verify current password against facility password
      const isCurrentPasswordValid = await bcrypt.compare(updateProfileDto.currentPassword, facility.password || '');
      if (!isCurrentPasswordValid) {
        // Also check auth user password
        const authUser = await this.authUserModel.findOne({ email: facility.email }).exec();
        if (authUser) {
          const isAuthPasswordValid = await bcrypt.compare(updateProfileDto.currentPassword, authUser.password);
          if (!isAuthPasswordValid) {
            throw new UnauthorizedException('Current password is incorrect');
          }
        } else {
          throw new UnauthorizedException('Current password is incorrect');
        }
      }

      const hashedPassword = await bcrypt.hash(updateProfileDto.password, 10);
      updateData.password = hashedPassword;

      // Update auth user password
      const authUser = await this.authUserModel.findOne({ email: facility.email }).exec();
      if (authUser) {
        authUser.password = hashedPassword;
        await authUser.save();
        this.logger.log(`Auth user password updated for facility: ${facility.email}`);
      }
    }

    // Update facility
    const updated = await this.facilityModel.findByIdAndUpdate(
      facility._id,
      updateData,
      { new: true, runValidators: true }
    ).select('-password').exec();

    if (!updated) {
      throw new NotFoundException('Failed to update facility');
    }

    // Update auth user email if it was changed
    if (updateProfileDto.email && updateProfileDto.email !== facility.email) {
      const authUser = await this.authUserModel.findOne({ email: facility.email }).exec();
      if (authUser) {
        authUser.email = updateProfileDto.email;
        await authUser.save();
        this.logger.log(`Auth user email updated from ${facility.email} to ${updateProfileDto.email}`);
      }
    }

    this.logger.log(`Facility profile updated: ${updated.name} (${updated.email || facility.email})`);

    return {
      message: 'Facility profile updated successfully',
      facility: updated,
    };
  }

  // Soft delete facility (sets isActive to false)
  async softDelete(id: string) {
    const facility = await this.facilityModel.findById(id);
    if (!facility) {
      throw new NotFoundException(`Facility with ID ${id} not found`);
    }

    // Soft delete: mark as deleted (and also set isActive to false so it cannot log in)
    const updatedFacility = await this.facilityModel
      .findByIdAndUpdate(
        id,
        { isDeleted: true, isActive: false },
        { new: true },
      )
      .select('-password')
      .exec();

    if (!updatedFacility) {
      throw new NotFoundException(`Facility with ID ${id} not found after update`);
    }

    // Also deactivate auth users associated with this facility
    await this.authUserModel.updateMany(
      { facilityId: id },
      { isActive: false }
    ).exec();

    this.logger.log(`Facility soft deleted: ${updatedFacility.name} (${updatedFacility.code})`);

    return {
      message: 'Facility deleted successfully (soft delete)',
      facility: updatedFacility,
    };
  }
}

