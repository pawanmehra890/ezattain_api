import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';
import { AdminSettings, AdminSettingsDocument } from './entities/admin-settings.entity';
import { Organisation, OrganisationDocument } from '../organisations/entities/organisation.entity';

@Injectable()
export class LogoService {
  private readonly logger = new Logger(LogoService.name);

  constructor(
    private readonly configService: ConfigService,
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
    @InjectModel(AdminSettings.name) private adminSettingsModel: Model<AdminSettingsDocument>,
    @InjectModel(Organisation.name) private organisationModel: Model<OrganisationDocument>,
  ) {
    // Configure Cloudinary
    cloudinary.config({
      cloud_name: this.configService.get<string>('CLOUDINARY_CLOUD_NAME') || 'dvbqbaimx',
      api_key: this.configService.get<string>('CLOUDINARY_API_KEY') || '323237579858439',
      api_secret: this.configService.get<string>('CLOUDINARY_API_SECRET') || 'wdGjYXv_5WSCRNosGSKho9ywNWY',
    });
    this.logger.log('Cloudinary configured successfully');
  }

  /**
   * Validate file size (5 MB limit)
   */
  private validateFileSize(base64String: string, maxSizeMB: number = 5): void {
    // Remove data URL prefix if present to get pure base64
    let base64Data = base64String;
    if (base64String.includes(',')) {
      base64Data = base64String.split(',')[1];
    } else {
      base64Data = base64String.replace(/^data:.*;base64,/, '');
    }

    // Calculate actual file size from base64
    // Base64 encoding increases size by ~33%, so actual size = (base64Length * 3) / 4
    const base64Length = base64Data.length;
    const actualFileSizeBytes = (base64Length * 3) / 4;
    const maxSizeBytes = maxSizeMB * 1024 * 1024; // Convert MB to bytes

    if (actualFileSizeBytes > maxSizeBytes) {
      const fileSizeMB = (actualFileSizeBytes / (1024 * 1024)).toFixed(2);
      throw new BadRequestException(
        `File size (${fileSizeMB} MB) exceeds the maximum allowed size of ${maxSizeMB} MB`,
      );
    }

    this.logger.log(`File size validated: ${(actualFileSizeBytes / (1024 * 1024)).toFixed(2)} MB`);
  }

  /**
   * Upload image to Cloudinary (Public wrapper)
   */
  async uploadImage(
    file: string, // Base64 string
    folder: string,
    publicId?: string,
  ): Promise<string> {
    return this.uploadToCloudinary(file, folder, publicId);
  }

  /**
   * Upload image to Cloudinary (Internal implementation)
   */
  private async uploadToCloudinary(
    file: string, // Base64 string
    folder: string,
    publicId?: string,
  ): Promise<string> {
    try {
      // Validate file size (5 MB limit)
      this.validateFileSize(file, 5);

      // Remove data URL prefix if present
      let base64Data = file;
      if (file.includes(',')) {
        base64Data = file.split(',')[1];
      } else {
        base64Data = file.replace(/^data:.*;base64,/, '');
      }

      const uploadOptions: any = {
        folder: `shelterly/${folder}`,
        resource_type: 'image',
        overwrite: true,
      };

      if (publicId) {
        uploadOptions.public_id = publicId;
      }

      const result = await cloudinary.uploader.upload(
        `data:image/png;base64,${base64Data}`,
        uploadOptions,
      );

      this.logger.log(`Image uploaded to Cloudinary: ${result.secure_url}`);
      return result.secure_url;
    } catch (error) {
      this.logger.error(`Error uploading to Cloudinary: ${error.message}`, error.stack);
      if (error instanceof BadRequestException) {
        throw error; // Re-throw validation errors
      }
      throw new BadRequestException(`Failed to upload image: ${error.message}`);
    }
  }

  /**
   * Delete image from Cloudinary
   */
  private async deleteFromCloudinary(imageUrl: string): Promise<void> {
    try {
      // Extract public_id from URL
      const urlParts = imageUrl.split('/');
      const filename = urlParts[urlParts.length - 1];
      const publicId = filename.split('.')[0];
      const folder = urlParts[urlParts.length - 2];

      await cloudinary.uploader.destroy(`shelterly/${folder}/${publicId}`);
      this.logger.log(`Image deleted from Cloudinary: ${imageUrl}`);
    } catch (error) {
      this.logger.warn(`Error deleting from Cloudinary: ${error.message}`);
      // Don't throw - continue even if deletion fails
    }
  }

  /**
   * Upload/Update Admin Logo
   */
  async uploadAdminLogo(file: string): Promise<{ logo: string; message: string }> {
    // Get or create admin settings document
    let adminSettings = await this.adminSettingsModel.findOne({ key: 'default' }).exec();

    if (!adminSettings) {
      adminSettings = new this.adminSettingsModel({ key: 'default' });
    }

    // Delete old admin logo if exists
    if (adminSettings.logo) {
      await this.deleteFromCloudinary(adminSettings.logo);
    }

    // Upload new logo
    const logoUrl = await this.uploadToCloudinary(file, 'admin', 'admin-logo');

    // Save to database
    adminSettings.logo = logoUrl;
    await adminSettings.save();

    return {
      logo: logoUrl,
      message: 'Admin logo uploaded successfully',
    };
  }

  /**
   * Get Admin Logo
   */
  async getAdminLogo(): Promise<{ logo: string | null }> {
    const adminSettings = await this.adminSettingsModel.findOne({ key: 'default' }).exec();

    return {
      logo: adminSettings?.logo || null,
    };
  }

  /**
   * Upload/Update Shelter Logo
   */
  async uploadShelterLogo(shelterId: string, file: string): Promise<{ logo: string; message: string }> {
    const shelter = await this.shelterModel.findById(shelterId).exec();
    if (!shelter) {
      throw new BadRequestException(`Shelter with ID ${shelterId} not found`);
    }

    // Delete old logo if exists
    if (shelter.logo) {
      await this.deleteFromCloudinary(shelter.logo);
    }

    // Upload new logo
    const logoUrl = await this.uploadToCloudinary(file, 'shelters', `shelter-${shelterId}`);

    // Update shelter with new logo
    shelter.logo = logoUrl;
    await shelter.save();

    return {
      logo: logoUrl,
      message: 'Shelter logo uploaded successfully',
    };
  }

  /**
   * Get Shelter Logo (includes organization logo if shelter has an active organization)
   */
  async getShelterLogo(shelterId: string): Promise<{
    logo: string | null;
    organisationLogo: string | null;
    organisationName: string | null;
  }> {
    const shelter = await this.shelterModel
      .findById(shelterId)
      .populate('organisationId', 'logo isActive name')
      .exec();

    if (!shelter) {
      throw new BadRequestException(`Shelter with ID ${shelterId} not found`);
    }

    // Get organization logo and name if shelter has an active organization
    let organisationLogo: string | null = null;
    let organisationName: string | null = null;
    if (shelter.organisationId) {
      const organisation = shelter.organisationId as any;
      if (organisation?.isActive) {
        organisationLogo = organisation?.logo || null;
        organisationName = organisation?.name || null;
      }
    }

    return {
      logo: shelter.logo || null,
      organisationLogo,
      organisationName,
    };
  }

  /**
   * Get All Logos (Admin + Shelter + Organisation)
   */
  async getAllLogos(shelterId?: string): Promise<{
    adminLogo: string | null;
    shelterLogo: string | null;
    organisationLogo: string | null;
  }> {
    // Get admin logo from database
    const adminSettings = await this.adminSettingsModel.findOne({ key: 'default' }).exec();

    const result: {
      adminLogo: string | null;
      shelterLogo: string | null;
      organisationLogo: string | null;
    } = {
      adminLogo: adminSettings?.logo || null,
      shelterLogo: null,
      organisationLogo: null,
    };

    if (shelterId) {
      const shelter = await this.shelterModel
        .findById(shelterId)
        .populate('organisationId', 'logo isActive')
        .exec();

      if (shelter) {
        result.shelterLogo = shelter.logo || null;

        // Get organization logo if shelter has an active organization
        if (shelter.organisationId) {
          const organisation = shelter.organisationId as any;
          if (organisation?.isActive && organisation?.logo) {
            result.organisationLogo = organisation.logo;
          }
        }
      }
    }

    return result;
  }
}
