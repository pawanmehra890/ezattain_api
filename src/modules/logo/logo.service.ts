import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
// import { v2 as cloudinary } from 'cloudinary'; // TODO: Re-enable when switching back to Cloudinary
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Shelter } from '../shelters/entities/shelter.entity';
import { AdminSettings } from './entities/admin-settings.entity';
import { Organisation } from '../organisations/entities/organisation.entity';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class LogoService {
  private readonly logger = new Logger(LogoService.name);

  // Local uploads directory (relative to project root)
  private readonly uploadsDir = path.join(process.cwd(), 'public', 'uploads');

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(AdminSettings) private adminSettingsRepo: Repository<AdminSettings>,
    @InjectRepository(Organisation) private organisationRepo: Repository<Organisation>,
  ) {
    // TODO: Re-enable Cloudinary config when switching back
    // cloudinary.config({
    //   cloud_name: this.configService.get<string>('CLOUDINARY_CLOUD_NAME'),
    //   api_key: this.configService.get<string>('CLOUDINARY_API_KEY'),
    //   api_secret: this.configService.get<string>('CLOUDINARY_API_SECRET'),
    // });
    // this.logger.log('Cloudinary configured successfully');

    // Ensure local uploads directory exists
    if (!fs.existsSync(this.uploadsDir)) {
      fs.mkdirSync(this.uploadsDir, { recursive: true });
    }
    this.logger.log(`Local uploads directory ready: ${this.uploadsDir}`);
  }

  private validateFileSize(base64String: string, maxSizeMB = 5): void {
    let base64Data = base64String.includes(',') ? base64String.split(',')[1] : base64String.replace(/^data:.*;base64,/, '');
    const actualFileSizeBytes = (base64Data.length * 3) / 4;
    const maxSizeBytes = maxSizeMB * 1024 * 1024;
    if (actualFileSizeBytes > maxSizeBytes) {
      const fileSizeMB = (actualFileSizeBytes / (1024 * 1024)).toFixed(2);
      throw new BadRequestException(`File size (${fileSizeMB} MB) exceeds the maximum allowed size of ${maxSizeMB} MB`);
    }
    this.logger.log(`File size validated: ${(actualFileSizeBytes / (1024 * 1024)).toFixed(2)} MB`);
  }

  async uploadImage(file: string, folder: string, publicId?: string): Promise<string> {
    // TODO: Switch back to Cloudinary: return this.uploadToCloudinary(file, folder, publicId);
    return this.uploadToLocal(file, folder, publicId);
  }

  // ─── LOCAL DISK UPLOAD (temporary, replaces Cloudinary) ──────────────────────
  private async uploadToLocal(file: string, folder: string, publicId?: string): Promise<string> {
    try {
      this.validateFileSize(file, 5);

      // Strip base64 header and decode to buffer
      const base64Data = file.includes(',') ? file.split(',')[1] : file.replace(/^data:.*;base64,/, '');
      const buffer = Buffer.from(base64Data, 'base64');

      // Build destination directory: public/uploads/<folder>/
      const destDir = path.join(this.uploadsDir, folder);
      if (!fs.existsSync(destDir)) {
        fs.mkdirSync(destDir, { recursive: true });
      }

      // Use publicId as filename if provided, otherwise generate a timestamped name
      const filename = publicId ? `${publicId}.png` : `${folder}-${Date.now()}.png`;
      const filePath = path.join(destDir, filename);

      fs.writeFileSync(filePath, buffer);

      // Return a server-relative URL path (served via useStaticAssets in main.ts)
      const relativePath = `/uploads/${folder}/${filename}`;
      this.logger.log(`Image saved locally: ${filePath} → URL: ${relativePath}`);
      return relativePath;
    } catch (error) {
      this.logger.error(`Error saving image locally: ${error.message}`, error.stack);
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException(`Failed to save image locally: ${error.message}`);
    }
  }

  // ─── CLOUDINARY UPLOAD (commented out until re-enabled) ──────────────────────
  // private async uploadToCloudinary(file: string, folder: string, publicId?: string): Promise<string> {
  //   try {
  //     this.validateFileSize(file, 5);
  //     let base64Data = file.includes(',') ? file.split(',')[1] : file.replace(/^data:.*;base64,/, '');
  //     const uploadOptions: any = { folder: `shelterly/${folder}`, resource_type: 'image', overwrite: true };
  //     if (publicId) uploadOptions.public_id = publicId;
  //     const result = await cloudinary.uploader.upload(`data:image/png;base64,${base64Data}`, uploadOptions);
  //     this.logger.log(`Image uploaded to Cloudinary: ${result.secure_url}`);
  //     return result.secure_url;
  //   } catch (error) {
  //     this.logger.error(`Error uploading to Cloudinary: ${error.message}`, error.stack);
  //     if (error instanceof BadRequestException) throw error;
  //     throw new BadRequestException(`Failed to upload image: ${error.message}`);
  //   }
  // }

  // ─── CLOUDINARY DELETE (commented out until re-enabled) ──────────────────────
  // private async deleteFromCloudinary(imageUrl: string): Promise<void> {
  //   try {
  //     const urlParts = imageUrl.split('/');
  //     const filename = urlParts[urlParts.length - 1];
  //     const publicId = filename.split('.')[0];
  //     const folder = urlParts[urlParts.length - 2];
  //     await cloudinary.uploader.destroy(`shelterly/${folder}/${publicId}`);
  //     this.logger.log(`Image deleted from Cloudinary: ${imageUrl}`);
  //   } catch (error) {
  //     this.logger.warn(`Error deleting from Cloudinary: ${error.message}`);
  //   }
  // }

  // ─── LOCAL DELETE (replaces Cloudinary delete) ───────────────────────────────
  private async deleteLocalFile(imageUrl: string): Promise<void> {
    try {
      // imageUrl is like /uploads/admin/admin-logo.png
      const filePath = path.join(process.cwd(), 'public', imageUrl);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        this.logger.log(`Local file deleted: ${filePath}`);
      }
    } catch (error) {
      this.logger.warn(`Error deleting local file: ${error.message}`);
    }
  }


  async uploadAdminLogo(file: string): Promise<{ logo: string; message: string }> {
    let adminSettings = await this.adminSettingsRepo.findOne({ where: { key: 'default' } });
    if (!adminSettings) {
      adminSettings = this.adminSettingsRepo.create({ key: 'default' });
    }
    // TODO: Re-enable Cloudinary delete: if (adminSettings.logo) await this.deleteFromCloudinary(adminSettings.logo);
    if (adminSettings.logo) await this.deleteLocalFile(adminSettings.logo);
    const logoUrl = await this.uploadToLocal(file, 'admin', 'admin-logo');
    adminSettings.logo = logoUrl;
    await this.adminSettingsRepo.save(adminSettings);
    return { logo: logoUrl, message: 'Admin logo uploaded successfully' };
  }

  async getAdminLogo(): Promise<{ logo: string | null }> {
    const adminSettings = await this.adminSettingsRepo.findOne({ where: { key: 'default' } });
    return { logo: adminSettings?.logo || null };
  }

  async uploadShelterLogo(shelterId: string, file: string): Promise<{ logo: string; message: string }> {
    const shelter = await this.shelterRepo.findOne({ where: { id: shelterId } });
    if (!shelter) throw new BadRequestException(`Shelter with ID ${shelterId} not found`);
    // TODO: Re-enable Cloudinary delete: if (shelter.logo) await this.deleteFromCloudinary(shelter.logo);
    if (shelter.logo) await this.deleteLocalFile(shelter.logo);
    const logoUrl = await this.uploadToLocal(file, 'shelters', `shelter-${shelterId}`);
    shelter.logo = logoUrl;
    await this.shelterRepo.save(shelter);
    return { logo: logoUrl, message: 'Shelter logo uploaded successfully' };
  }

  async getShelterLogo(shelterId: string): Promise<{ logo: string | null; organisationLogo: string | null; organisationName: string | null }> {
    const shelter = await this.shelterRepo.findOne({ where: { id: shelterId } });
    if (!shelter) throw new BadRequestException(`Shelter with ID ${shelterId} not found`);

    let organisationLogo: string | null = null;
    let organisationName: string | null = null;
    if (shelter.organisationId) {
      const org = await this.organisationRepo.findOne({ where: { id: shelter.organisationId } });
      if (org?.isActive) {
        organisationLogo = org.logo || null;
        organisationName = org.name || null;
      }
    }
    return { logo: shelter.logo || null, organisationLogo, organisationName };
  }

  async getAllLogos(shelterId?: string): Promise<{ adminLogo: string | null; shelterLogo: string | null; organisationLogo: string | null }> {
    const adminSettings = await this.adminSettingsRepo.findOne({ where: { key: 'default' } });
    const result: { adminLogo: string | null; shelterLogo: string | null; organisationLogo: string | null } = { adminLogo: adminSettings?.logo || null, shelterLogo: null, organisationLogo: null };
    if (shelterId) {
      const shelter = await this.shelterRepo.findOne({ where: { id: shelterId } });
      if (shelter) {
        result.shelterLogo = shelter.logo || null;
        if (shelter.organisationId) {
          const org = await this.organisationRepo.findOne({ where: { id: shelter.organisationId } });
          if (org?.isActive && org?.logo) result.organisationLogo = org.logo;
        }
      }
    }
    return result;
  }
}
