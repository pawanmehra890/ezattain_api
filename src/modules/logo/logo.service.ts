import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Shelter } from '../shelters/entities/shelter.entity';
import { AdminSettings } from './entities/admin-settings.entity';
import { Organisation } from '../organisations/entities/organisation.entity';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';

@Injectable()
export class LogoService {
  private readonly logger = new Logger(LogoService.name);
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly cdnUrl: string;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(AdminSettings) private adminSettingsRepo: Repository<AdminSettings>,
    @InjectRepository(Organisation) private organisationRepo: Repository<Organisation>,
  ) {
    this.bucket = this.configService.get<string>('AWS_S3_BUCKET') || '';
    this.cdnUrl = (this.configService.get<string>('AWS_CLOUDFRONT_URL') || '').replace(/\/$/, '');

    this.s3 = new S3Client({
      region: this.configService.get<string>('AWS_REGION') || 'us-east-1',
      credentials: {
        accessKeyId: this.configService.get<string>('AWS_ACCESS_KEY_ID') || '',
        secretAccessKey: this.configService.get<string>('AWS_SECRET_ACCESS_KEY') || '',
      },
    });

    this.logger.log(`S3 storage ready — bucket: ${this.bucket}, CDN: ${this.cdnUrl}`);
  }

  // ─── Validation ──────────────────────────────────────────────────────────────

  private validateFileSize(base64String: string, maxSizeMB = 5): void {
    const base64Data = base64String.includes(',')
      ? base64String.split(',')[1]
      : base64String.replace(/^data:.*;base64,/, '');
    const actualFileSizeBytes = (base64Data.length * 3) / 4;
    const maxSizeBytes = maxSizeMB * 1024 * 1024;
    if (actualFileSizeBytes > maxSizeBytes) {
      const fileSizeMB = (actualFileSizeBytes / (1024 * 1024)).toFixed(2);
      throw new BadRequestException(`File size (${fileSizeMB} MB) exceeds the maximum allowed size of ${maxSizeMB} MB`);
    }
  }


  // ─── Generic upload (for use during entity creation before ID is known) ──────

  async uploadImage(file: string, folder: string, publicId?: string): Promise<string> {
    return this.uploadToS3(file, folder, publicId || `${folder}-${Date.now()}`);
  }

  // ─── S3 Upload ───────────────────────────────────────────────────────────────

  private async uploadToS3(file: string, folder: string, publicId: string): Promise<string> {
    this.validateFileSize(file, 5);

    const base64Data = file.includes(',')
      ? file.split(',')[1]
      : file.replace(/^data:.*;base64,/, '');

    // Detect mime type from header or default to png
    const mimeMatch = file.match(/^data:(image\/\w+);base64,/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/png';
    const ext = mimeType.split('/')[1] || 'png';

    const key = `${folder}/${publicId}.${ext}`;
    const buffer = Buffer.from(base64Data, 'base64');

    await this.s3.send(new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
    }));

    const url = `${this.cdnUrl}/${key}`;
    this.logger.log(`Uploaded to S3: ${key} → ${url}`);
    return url;
  }

  // ─── S3 Delete ───────────────────────────────────────────────────────────────

  private async deleteFromS3(imageUrl: string): Promise<void> {
    try {
      // Extract key from CDN URL: https://cdn.cloudfront.net/folder/file.png → folder/file.png
      const key = imageUrl.replace(`${this.cdnUrl}/`, '');
      if (!key || key === imageUrl) return; // not an S3 URL, skip
      await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
      this.logger.log(`Deleted from S3: ${key}`);
    } catch (error) {
      this.logger.warn(`Error deleting from S3: ${error.message}`);
    }
  }


  // ─── Admin Logo ──────────────────────────────────────────────────────────────

  async uploadAdminLogo(file: string): Promise<{ logo: string; message: string }> {
    let adminSettings = await this.adminSettingsRepo.findOne({ where: { key: 'default' } });
    if (!adminSettings) {
      adminSettings = this.adminSettingsRepo.create({ key: 'default' });
    }
    if (adminSettings.logo) await this.deleteFromS3(adminSettings.logo);
    const logoUrl = await this.uploadToS3(file, 'admin', 'admin-logo');
    adminSettings.logo = logoUrl;
    await this.adminSettingsRepo.save(adminSettings);
    return { logo: logoUrl, message: 'Admin logo uploaded successfully' };
  }

  async getAdminLogo(): Promise<{ logo: string | null }> {
    const adminSettings = await this.adminSettingsRepo.findOne({ where: { key: 'default' } });
    return { logo: adminSettings?.logo || null };
  }

  // ─── Shelter Logo ─────────────────────────────────────────────────────────────

  async uploadShelterLogo(shelterId: string, file: string): Promise<{ logo: string; message: string }> {
    const shelter = await this.shelterRepo.findOne({ where: { id: shelterId } });
    if (!shelter) throw new BadRequestException(`Shelter with ID ${shelterId} not found`);
    if (shelter.logo) await this.deleteFromS3(shelter.logo);
    const logoUrl = await this.uploadToS3(file, 'shelters', `shelter-${shelterId}`);
    shelter.logo = logoUrl;
    await this.shelterRepo.save(shelter);
    return { logo: logoUrl, message: 'Shelter logo uploaded successfully' };
  }

  // ─── Organisation Logo ────────────────────────────────────────────────────────

  async uploadOrganisationLogo(organisationId: string, file: string): Promise<{ logo: string; message: string }> {
    const org = await this.organisationRepo.findOne({ where: { id: organisationId } });
    if (!org) throw new BadRequestException(`Organisation with ID ${organisationId} not found`);
    if (org.logo) await this.deleteFromS3(org.logo);
    const logoUrl = await this.uploadToS3(file, 'organisations', `org-${organisationId}`);
    org.logo = logoUrl;
    await this.organisationRepo.save(org);
    return { logo: logoUrl, message: 'Organisation logo uploaded successfully' };
  }


  // ─── Get Logos ────────────────────────────────────────────────────────────────

  async getShelterLogo(shelterId: string): Promise<{ logo: string | null; organisationLogo: string | null; organisationName: string | null }> {
    const shelter = await this.shelterRepo.findOne({ where: { id: shelterId } });
    if (!shelter) throw new BadRequestException(`Shelter with ID ${shelterId} not found`);

    let organisationLogo: string | null = null;
    let organisationName: string | null = null;
    if (shelter.organisationId) {
      const org = await this.organisationRepo.findOne({ where: { id: shelter.organisationId } });
      if (org) {
        organisationLogo = org.logo || null;
        organisationName = org.name || null;
      }
    }
    return { logo: shelter.logo || null, organisationLogo, organisationName };
  }

  async getAllLogos(shelterId?: string): Promise<{ adminLogo: string | null; shelterLogo: string | null; organisationLogo: string | null }> {
    const adminSettings = await this.adminSettingsRepo.findOne({ where: { key: 'default' } });
    const result: { adminLogo: string | null; shelterLogo: string | null; organisationLogo: string | null } = {
      adminLogo: adminSettings?.logo || null,
      shelterLogo: null,
      organisationLogo: null,
    };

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
