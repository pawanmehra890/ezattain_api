import { Injectable, Logger, ConflictException, NotFoundException, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { Shelter, ShelterDocument } from './entities/shelter.entity';
import { CreateShelterDto } from './dto/create-shelter.dto';
import { UpdateShelterCredentialsDto } from './dto/update-shelter-credentials.dto';
import { UpdateShelterProfileDto } from './dto/update-shelter-profile.dto';
import { AuthUser, AuthUserDocument } from '../auth/entities/auth-user.entity';
import { EmailService } from '../email/email.service';

@Injectable()
export class SheltersService {
  private readonly logger = new Logger(SheltersService.name);

  constructor(
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
    @InjectModel(AuthUser.name) private authUserModel: Model<AuthUserDocument>,
    private readonly emailService: EmailService,
  ) {
    // Fix email index to be sparse (allows multiple null/undefined values)
    this.fixEmailIndex().catch(error => {
      this.logger.warn(`Failed to fix email index: ${error.message}`);
    });
  }

  /**
   * One-time migration: ensure the email index is sparse so that multiple shelters
   * can exist without an email address (only the email_1 index needs this migration;
   * dhsid and email are already declared sparse via @Prop in the schema decorator,
   * and phone must NOT have a unique constraint since duplicate phone values can exist).
   */
  private async fixEmailIndex() {
    try {
      // Drop the non-sparse email_1 index if it exists, then let Mongoose
      // recreate it as sparse+unique via the schema @Prop definition on next sync.
      try {
        await this.shelterModel.collection.dropIndex('email_1');
        this.logger.log('Dropped existing email index');
      } catch (error: any) {
        if (error.code !== 27) { // 27 = IndexNotFound — already gone, nothing to do
          this.logger.warn(`Error dropping email index: ${error.message}`);
        }
      }

      // Drop any stale phone_1 unique index that may have been created previously.
      // Phone is NOT unique across shelters (duplicates legitimately exist in the DB).
      try {
        await this.shelterModel.collection.dropIndex('phone_1');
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

  async create(createShelterDto: CreateShelterDto) {
    try {
      this.logger.log(`[CREATE SHELTER] Starting - Request data: ${JSON.stringify(createShelterDto)}`);

      // If id is provided -> UPDATE existing shelter (upsert behavior on same API)
      if (createShelterDto.id) {
        this.logger.log(`[CREATE SHELTER] Update mode - ID: ${createShelterDto.id}`);

        try {
          const shelter = await this.shelterModel.findById(createShelterDto.id);
          if (!shelter) {
            this.logger.error(`[CREATE SHELTER] Shelter not found with ID: ${createShelterDto.id}`);
            throw new NotFoundException(`Shelter with ID ${createShelterDto.id} not found`);
          }

          this.logger.log(`[CREATE SHELTER] Found existing shelter: ${shelter.name} (${shelter.code})`);

          // If code is being changed, ensure new code is unique
          if (createShelterDto.code && createShelterDto.code !== shelter.code) {
            this.logger.log(`[CREATE SHELTER] Checking code uniqueness: ${createShelterDto.code}`);
            const existingWithCode = await this.shelterModel.findOne({ code: createShelterDto.code });
            if (existingWithCode) {
              this.logger.error(`[CREATE SHELTER] Code already exists: ${createShelterDto.code}`);
              throw new ConflictException(`Shelter with code ${createShelterDto.code} already exists`);
            }
          }

          // If phone is being changed, ensure new phone is unique
          if (createShelterDto.phone && createShelterDto.phone !== shelter.phone) {
            this.logger.log(`[CREATE SHELTER] Checking phone uniqueness: ${createShelterDto.phone}`);
            const existingWithPhone = await this.shelterModel.findOne({ phone: createShelterDto.phone });
            if (existingWithPhone) {
              this.logger.error(`[CREATE SHELTER] Phone already exists: ${createShelterDto.phone}`);
              throw new ConflictException(`Shelter with phone number ${createShelterDto.phone} already exists`);
            }
          }

          // If dhsid is being changed, ensure new dhsid is unique
          if (createShelterDto.dhsid && createShelterDto.dhsid !== shelter.dhsid) {
            this.logger.log(`[CREATE SHELTER] Checking dhsid uniqueness: ${createShelterDto.dhsid}`);
            const existingWithDhsid = await this.shelterModel.findOne({ dhsid: createShelterDto.dhsid });
            if (existingWithDhsid) {
              this.logger.error(`[CREATE SHELTER] DHSID already exists: ${createShelterDto.dhsid}`);
              throw new ConflictException(`Shelter with DHSID ${createShelterDto.dhsid} already exists`);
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
          if (createShelterDto.dhsid !== undefined) updateData.dhsid = createShelterDto.dhsid;
          if (createShelterDto.zipCode !== undefined) updateData.zipCode = createShelterDto.zipCode;
          if (createShelterDto.billingEmail !== undefined) updateData.billingEmail = createShelterDto.billingEmail;
          if (createShelterDto.organisationId !== undefined) updateData.organisationId = createShelterDto.organisationId;

          this.logger.log(`[CREATE SHELTER] Update data: ${JSON.stringify(updateData)}`);

          const updatedShelter = await this.shelterModel
            .findByIdAndUpdate(createShelterDto.id, updateData, { new: true })
            .select('-password')
            .exec();

          if (!updatedShelter) {
            this.logger.error(`[CREATE SHELTER] Shelter not found after update: ${createShelterDto.id}`);
            throw new NotFoundException(`Shelter with ID ${createShelterDto.id} not found after update`);
          }

          this.logger.log(
            `[CREATE SHELTER] Shelter updated successfully: ${updatedShelter.name} (${updatedShelter.code}) - status: ${updatedShelter.isActive ? 'active' : 'inactive'}`,
          );

          return {
            message: 'Shelter updated successfully',
            shelter: updatedShelter,
          };
        } catch (error) {
          this.logger.error(`[CREATE SHELTER] Error in update mode: ${error.message}`, error.stack);
          throw error;
        }
      }

      // No id -> CREATE new shelter
      this.logger.log(`[CREATE SHELTER] Create mode - Name: ${createShelterDto.name}, Code: ${createShelterDto.code}`);

      // Validate required fields for creation
      if (!createShelterDto.name || !createShelterDto.code) {
        this.logger.error(`[CREATE SHELTER] Missing required fields - name: ${createShelterDto.name}, code: ${createShelterDto.code}`);
        throw new BadRequestException('Name and code are required when creating a new shelter');
      }

      // Check if shelter code already exists
      this.logger.log(`[CREATE SHELTER] Checking if code exists: ${createShelterDto.code}`);
      const existingShelter = await this.shelterModel.findOne({ code: createShelterDto.code });
      if (existingShelter) {
        this.logger.error(`[CREATE SHELTER] Code already exists: ${createShelterDto.code}`);
        throw new ConflictException(`Shelter with code ${createShelterDto.code} already exists`);
      }

      // Check if phone number already exists (if provided)
      if (createShelterDto.phone) {
        this.logger.log(`[CREATE SHELTER] Checking if phone exists: ${createShelterDto.phone}`);
        const existingShelterWithPhone = await this.shelterModel.findOne({ phone: createShelterDto.phone });
        if (existingShelterWithPhone) {
          this.logger.error(`[CREATE SHELTER] Phone already exists: ${createShelterDto.phone}`);
          throw new ConflictException(`Shelter with phone number ${createShelterDto.phone} already exists`);
        }
      }

      // Check if dhsid already exists (if provided)
      if (createShelterDto.dhsid) {
        this.logger.log(`[CREATE SHELTER] Checking if dhsid exists: ${createShelterDto.dhsid}`);
        const existingShelterWithDhsid = await this.shelterModel.findOne({ dhsid: createShelterDto.dhsid });
        if (existingShelterWithDhsid) {
          this.logger.error(`[CREATE SHELTER] DHSID already exists: ${createShelterDto.dhsid}`);
          throw new ConflictException(`Shelter with DHSID ${createShelterDto.dhsid} already exists`);
        }
      }

      // Create shelter without email and password
      this.logger.log(`[CREATE SHELTER] Creating shelter in database...`);
      const shelterData: any = {
        name: createShelterDto.name,
        code: createShelterDto.code,
        role: 'shelter',
        isActive: createShelterDto.isActive ?? true,
      };

      // Only include optional fields if they are provided (not null/undefined)
      if (createShelterDto.address !== undefined && createShelterDto.address !== null) {
        shelterData.address = createShelterDto.address;
      }
      if (createShelterDto.city !== undefined && createShelterDto.city !== null) {
        shelterData.city = createShelterDto.city;
      }
      if (createShelterDto.phone !== undefined && createShelterDto.phone !== null) {
        shelterData.phone = createShelterDto.phone;
      }
      if (createShelterDto.state !== undefined && createShelterDto.state !== null) {
        shelterData.state = createShelterDto.state;
      }
      if (createShelterDto.token !== undefined && createShelterDto.token !== null) {
        shelterData.token = createShelterDto.token;
      }
      if (createShelterDto.customerId !== undefined && createShelterDto.customerId !== null) {
        shelterData.customerId = createShelterDto.customerId;
      }
      if (createShelterDto.dhsid !== undefined && createShelterDto.dhsid !== null) {
        shelterData.dhsid = createShelterDto.dhsid;
      }
      if (createShelterDto.zipCode !== undefined && createShelterDto.zipCode !== null) {
        shelterData.zipCode = createShelterDto.zipCode;
      }
      if (createShelterDto.billingEmail !== undefined && createShelterDto.billingEmail !== null) {
        shelterData.billingEmail = createShelterDto.billingEmail;
      }
      if (createShelterDto.organisationId !== undefined && createShelterDto.organisationId !== null) {
        shelterData.organisationId = createShelterDto.organisationId;
      }

      // Don't include email field at all when creating (not null, not undefined)
      // This allows the sparse unique index to work correctly - multiple documents without email are allowed
      // Only include email if it's explicitly provided (which shouldn't happen during creation)

      this.logger.log(`[CREATE SHELTER] Shelter data to create: ${JSON.stringify(shelterData)}`);

      const shelter = await this.shelterModel.create(shelterData);

      // Model.create returns an array when passed an array, or a single document when passed an object
      // Since we're passing a single object, we need to ensure we get the first element if it's an array
      const shelterDoc = Array.isArray(shelter) ? shelter[0] : shelter;

      this.logger.log(`[CREATE SHELTER] Shelter created successfully: ${shelterDoc.name} (${shelterDoc.code}) - ID: ${shelterDoc._id}`);

      return {
        message: 'Shelter created successfully. Use update credentials API to set email and password.',
        shelter: shelterDoc.toObject(),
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

  async findAll(search?: string, organisationId?: string, page: number = 1, limit: number = 10, noPagination: boolean = false) {
    const query: any = {};

    if (search && search.trim()) {
      const s = search.trim();
      query.$or = [
        { name: { $regex: s, $options: 'i' } },
        { code: { $regex: s, $options: 'i' } },
        { city: { $regex: s, $options: 'i' } },
        { state: { $regex: s, $options: 'i' } },
        { phone: { $regex: s, $options: 'i' } },
        { dhsid: { $regex: s, $options: 'i' } },
        { zipCode: { $regex: s, $options: 'i' } },
        { email: { $regex: s, $options: 'i' } },
      ];
    }

    if (organisationId && organisationId.trim()) {
      query.organisationId = organisationId.trim();
    }

    const mapShelter = (shelter: any) => ({
      ...shelter,
      status: shelter.isDeleted ? 'deleted' : (shelter.isActive ? 'active' : 'inactive'),
    });

    // noPagination: return all records as plain array (for dropdowns)
    if (noPagination) {
      const shelters = await this.shelterModel
        .find(query)
        .select('-password')
        .sort({ name: 1 })
        .lean()
        .exec();
      return shelters.map(mapShelter);
    }

    const skip = (page - 1) * limit;
    const total = await this.shelterModel.countDocuments(query).exec();

    const shelters = await this.shelterModel
      .find(query)
      .select('-password')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()
      .exec();

    return { data: shelters.map(mapShelter), total, page, limit };
  }

  async findOne(id: string) {
    const shelter = await this.shelterModel.findById(id).select('-password').lean().exec();
    if (!shelter) {
      return null;
    }
    // Return with status field to match findAll format
    return {
      ...shelter,
      status: shelter.isDeleted ? 'deleted' : (shelter.isActive ? 'active' : 'inactive'),
    };
  }

  async findByCode(code: string) {
    const shelter = await this.shelterModel.findOne({ code }).select('-password').exec();
    return shelter;
  }

  async findByEmail(email: string) {
    const shelter = await this.shelterModel.findOne({ email }).select('-password').exec();
    return shelter;
  }

  // Get shelter data by email (for "me" endpoint)
  async getShelterData(email: string) {
    const shelter = await this.shelterModel
      .findOne({ email, role: 'shelter' })
      .select('-password')
      .populate('organisationId', 'name isActive')
      .lean()
      .exec();
    if (!shelter) {
      throw new NotFoundException('Shelter not found');
    }
    if (!shelter.isActive || (shelter as any).isDeleted) {
      throw new BadRequestException('Shelter account is inactive or deleted');
    }
    const organisation = shelter.organisationId as any;
    return {
      ...shelter,
      organisationName: organisation?.name ?? null,
    };
  }

  // Update shelter profile (including password)
  async updateShelterProfile(email: string, updateProfileDto: UpdateShelterProfileDto) {
    const shelter = await this.shelterModel.findOne({ email, role: 'shelter' }).exec();
    if (!shelter) {
      throw new NotFoundException('Shelter not found');
    }
    if (!shelter.isActive || shelter.isDeleted) {
      throw new BadRequestException('Shelter account is inactive or deleted');
    }

    // Check if email is being updated and if it already exists
    if (updateProfileDto.email && updateProfileDto.email !== shelter.email) {
      const existingShelter = await this.shelterModel.findOne({
        email: updateProfileDto.email,
        _id: { $ne: shelter._id }
      });
      if (existingShelter) {
        throw new ConflictException(`Shelter with email ${updateProfileDto.email} already exists`);
      }

      // Check auth users
      const existingAuthUser = await this.authUserModel.findOne({ email: updateProfileDto.email });
      if (existingAuthUser) {
        throw new ConflictException(`User with email ${updateProfileDto.email} already exists`);
      }
    }

    // Check if dhsid is being updated and if it already exists
    if (updateProfileDto.dhsid && updateProfileDto.dhsid !== shelter.dhsid) {
      const existingShelter = await this.shelterModel.findOne({
        dhsid: updateProfileDto.dhsid,
        _id: { $ne: shelter._id }
      });
      if (existingShelter) {
        throw new ConflictException(`Shelter with dhsid ${updateProfileDto.dhsid} already exists`);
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
    if (updateProfileDto.firstName !== undefined) updateData.firstName = updateProfileDto.firstName;
    if (updateProfileDto.lastName !== undefined) updateData.lastName = updateProfileDto.lastName;
    if (updateProfileDto.mobileNumber !== undefined) updateData.mobileNumber = updateProfileDto.mobileNumber;

    // Handle password update (also update auth user)
    if (updateProfileDto.password) {
      // Verify current password is provided and correct
      if (!updateProfileDto.currentPassword) {
        throw new BadRequestException('Current password is required when updating password');
      }

      // Verify current password against shelter password
      const isCurrentPasswordValid = await bcrypt.compare(updateProfileDto.currentPassword, shelter.password || '');
      if (!isCurrentPasswordValid) {
        // Also check auth user password
        const authUser = await this.authUserModel.findOne({ email: shelter.email }).exec();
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
      const authUser = await this.authUserModel.findOne({ email: shelter.email }).exec();
      if (authUser) {
        authUser.password = hashedPassword;
        await authUser.save();
        this.logger.log(`Auth user password updated for shelter: ${shelter.email}`);
      }
    }

    // Update shelter
    const updated = await this.shelterModel.findByIdAndUpdate(
      shelter._id,
      updateData,
      { new: true, runValidators: true }
    ).select('-password').exec();

    if (!updated) {
      throw new NotFoundException('Failed to update shelter');
    }

    // Update auth user email if it was changed
    if (updateProfileDto.email && updateProfileDto.email !== shelter.email) {
      const authUser = await this.authUserModel.findOne({ email: shelter.email }).exec();
      if (authUser) {
        authUser.email = updateProfileDto.email;
        await authUser.save();
        this.logger.log(`Auth user email updated from ${shelter.email} to ${updateProfileDto.email}`);
      }
    }

    this.logger.log(`Shelter profile updated: ${updated.name} (${updated.email || shelter.email})`);

    return {
      message: 'Shelter profile updated successfully',
      shelter: updated,
    };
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

