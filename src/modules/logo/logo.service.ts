import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';

@Injectable()
export class LogoService {
  private readonly logger = new Logger(LogoService.name);
  private adminLogoUrl: string | null = null; // Store admin logo in memory (can be moved to DB if needed)

  constructor(
    private readonly configService: ConfigService,
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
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
   * Upload image to Cloudinary
   */
  private async uploadToCloudinary(
    file: string, // Base64 string
    folder: string,
    publicId?: string,
  ): Promise<string> {
    try {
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
    // Delete old admin logo if exists
    if (this.adminLogoUrl) {
      await this.deleteFromCloudinary(this.adminLogoUrl);
    }

    // Upload new logo
    const logoUrl = await this.uploadToCloudinary(file, 'admin', 'admin-logo');
    this.adminLogoUrl = logoUrl;

    return {
      logo: logoUrl,
      message: 'Admin logo uploaded successfully',
    };
  }

  /**
   * Get Admin Logo
   */
  async getAdminLogo(): Promise<{ logo: string | null }> {
    return {
      logo: this.adminLogoUrl,
    };
  }

  /**
   * Upload/Update Shelter Logo (by Admin)
   */
  async uploadShelterLogoByAdmin(shelterId: string, file: string): Promise<{ logo: string; message: string }> {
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
      message: `Shelter logo uploaded successfully for ${shelter.name}`,
    };
  }

  /**
   * Upload/Update Shelter Logo (by Shelter)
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
   * Get Shelter Logo
   */
  async getShelterLogo(shelterId: string): Promise<{ logo: string | null }> {
    const shelter = await this.shelterModel.findById(shelterId).exec();
    if (!shelter) {
      throw new BadRequestException(`Shelter with ID ${shelterId} not found`);
    }

    return {
      logo: shelter.logo || null,
    };
  }

  /**
   * Get All Logos (Admin + Shelter)
   */
  async getAllLogos(shelterId?: string): Promise<{
    adminLogo: string | null;
    shelterLogo: string | null;
  }> {
    const result: {
      adminLogo: string | null;
      shelterLogo: string | null;
    } = {
      adminLogo: this.adminLogoUrl,
      shelterLogo: null,
    };

    if (shelterId) {
      const shelter = await this.shelterModel.findById(shelterId).exec();
      if (shelter) {
        result.shelterLogo = shelter.logo || null;
      }
    }

    return result;
  }
}
