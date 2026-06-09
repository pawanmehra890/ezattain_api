import { Injectable, Logger, BadRequestException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Shelter } from "../shelters/entities/shelter.entity";
import { AdminSettings } from "./entities/admin-settings.entity";
import { Organisation } from "../organisations/entities/organisation.entity";
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";

@Injectable()
export class LogoService {
  private readonly logger = new Logger(LogoService.name);
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly cdnUrl: string;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(AdminSettings)
    private adminSettingsRepo: Repository<AdminSettings>,
    @InjectRepository(Organisation)
    private organisationRepo: Repository<Organisation>,
  ) {
    this.bucket = this.configService.get<string>("AWS_S3_BUCKET") || "";
    this.cdnUrl = (
      this.configService.get<string>("AWS_CLOUDFRONT_URL") || ""
    ).replace(/\/$/, "");

    this.s3 = new S3Client({
      region: this.configService.get<string>("AWS_REGION") || "us-east-1",
      credentials: {
        accessKeyId: this.configService.get<string>("AWS_ACCESS_KEY_ID") || "",
        secretAccessKey:
          this.configService.get<string>("AWS_SECRET_ACCESS_KEY") || "",
      },
    });

    this.logger.log(
      `S3 storage ready — bucket: ${this.bucket}, CDN: ${this.cdnUrl}`,
    );
  }

  // ─── Validation ──────────────────────────────────────────────────────────────

  private validateBase64Image(file: string): void {
    if (!file?.trim()) {
      throw new BadRequestException("Image file is required");
    }
    if (/^https?:\/\//i.test(file.trim())) {
      throw new BadRequestException(
        "Invalid image data. Expected base64-encoded image, not a URL.",
      );
    }
    const base64Data = file.includes(",")
      ? file.split(",")[1]
      : file.replace(/^data:.*;base64,/, "");
    if (!base64Data || !/^[A-Za-z0-9+/=\s]+$/.test(base64Data)) {
      throw new BadRequestException(
        "Invalid image data. Expected base64-encoded image.",
      );
    }
  }

  private validateFileSize(base64String: string, maxSizeMB = 5): void {
    const base64Data = base64String.includes(",")
      ? base64String.split(",")[1]
      : base64String.replace(/^data:.*;base64,/, "");
    const actualFileSizeBytes = (base64Data.length * 3) / 4;
    const maxSizeBytes = maxSizeMB * 1024 * 1024;
    if (actualFileSizeBytes > maxSizeBytes) {
      const fileSizeMB = (actualFileSizeBytes / (1024 * 1024)).toFixed(2);
      throw new BadRequestException(
        `File size (${fileSizeMB} MB) exceeds the maximum allowed size of ${maxSizeMB} MB`,
      );
    }
  }

  // ─── Generic upload (for use during entity creation before ID is known) ──────

  async uploadImage(
    file: string,
    folder: string,
    publicId?: string,
  ): Promise<string> {
    return this.uploadToS3(file, folder, publicId || `${folder}-${Date.now()}`);
  }

  // ─── S3 Upload ───────────────────────────────────────────────────────────────

  private async uploadToS3(
    file: string,
    folder: string,
    publicId: string,
  ): Promise<string> {
    this.validateFileSize(file, 5);

    const base64Data = file.includes(",")
      ? file.split(",")[1]
      : file.replace(/^data:.*;base64,/, "");

    // Detect mime type from header or default to png
    const mimeMatch = file.match(/^data:(image\/\w+);base64,/);
    const mimeType = mimeMatch ? mimeMatch[1] : "image/png";
    const ext = mimeType.split("/")[1] || "png";

    const key = `${folder}/${publicId}.${ext}`;
    const buffer = Buffer.from(base64Data, "base64");

    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
      }),
    );

    const url = `${this.cdnUrl}/${key}`;
    this.logger.log(`Uploaded to S3: ${key} → ${url}`);
    return url;
  }

  // ─── S3 Delete ───────────────────────────────────────────────────────────────

  private async deleteFromS3(imageUrl: string): Promise<void> {
    try {
      let key: string | null = null;
      // Handle CloudFront URLs: https://xxx.cloudfront.net/folder/file.png
      if (this.cdnUrl && imageUrl.startsWith(this.cdnUrl)) {
        key = imageUrl.replace(`${this.cdnUrl}/`, "");
      }
      // Handle S3 URLs: https://bucket.s3.region.amazonaws.com/folder/file.png
      const s3UrlMatch = imageUrl.match(
        /https?:\/\/[^/]+\.amazonaws\.com\/(.+)/,
      );
      if (s3UrlMatch) key = s3UrlMatch[1];

      if (!key) return; // not a known S3/CDN URL, skip
      await this.s3.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      this.logger.log(`Deleted from S3: ${key}`);
    } catch (error) {
      this.logger.warn(`Error deleting from S3: ${error.message}`);
    }
  }

  // ─── Admin Logo ──────────────────────────────────────────────────────────────

  async uploadAdminLogo(
    file: string,
  ): Promise<{ logo: string; message: string }> {
    let adminSettings = await this.adminSettingsRepo.findOne({
      where: { key: "default" },
    });
    if (!adminSettings) {
      adminSettings = this.adminSettingsRepo.create({ key: "default" });
    }
    if (adminSettings.logo) await this.deleteFromS3(adminSettings.logo);
    const logoUrl = await this.uploadToS3(
      file,
      "admin",
      `admin-logo-${Date.now()}`,
    );
    adminSettings.logo = logoUrl;
    await this.adminSettingsRepo.save(adminSettings);
    return { logo: logoUrl, message: "Admin logo uploaded successfully" };
  }

  async getAdminLogo(): Promise<{ logo: string | null }> {
    const adminSettings = await this.adminSettingsRepo.findOne({
      where: { key: "default" },
    });
    return { logo: adminSettings?.logo || null };
  }

  // ─── Shelter Logo ─────────────────────────────────────────────────────────────

  async uploadShelterLogo(
    shelterId: string,
    file: string,
  ): Promise<{ logo: string; message: string }> {
    this.validateBase64Image(file);
    const shelter = await this.shelterRepo.findOne({
      where: { id: shelterId },
    });
    if (!shelter)
      throw new BadRequestException(`Shelter with ID ${shelterId} not found`);
    if (shelter.logo) await this.deleteFromS3(shelter.logo);
    const logoUrl = await this.uploadToS3(
      file,
      "shelters",
      `shelter-${shelterId}-${Date.now()}`,
    );
    shelter.logo = logoUrl;
    await this.shelterRepo.save(shelter);
    return {
      logo: logoUrl,
      message: "Facility logo has been uploaded successfully",
    };
  }

  // ─── Organisation Logo ────────────────────────────────────────────────────────

  async uploadOrganisationLogo(
    organisationId: string,
    file: string,
  ): Promise<{ logo: string; message: string }> {
    const org = await this.organisationRepo.findOne({
      where: { id: organisationId },
    });
    if (!org)
      throw new BadRequestException(
        `Organisation with ID ${organisationId} not found`,
      );
    if (org.logo) await this.deleteFromS3(org.logo);
    const logoUrl = await this.uploadToS3(
      file,
      "organisations",
      `org-${organisationId}`,
    );
    org.logo = logoUrl;
    await this.organisationRepo.save(org);
    return {
      logo: logoUrl,
      message: "Organisation logo uploaded successfully",
    };
  }

  // ─── Get Logos ────────────────────────────────────────────────────────────────

  async getShelterLogo(shelterId: string): Promise<{
    logo: string | null;
    organisationLogo: string | null;
    organisationName: string | null;
  }> {
    const shelter = await this.shelterRepo.findOne({
      where: { id: shelterId },
    });
    if (!shelter)
      throw new BadRequestException(`Shelter with ID ${shelterId} not found`);

    let organisationLogo: string | null = null;
    let organisationName: string | null = null;
    if (shelter.organisationId) {
      const org = await this.organisationRepo.findOne({
        where: { id: shelter.organisationId },
      });
      if (org) {
        organisationLogo = org.logo || null;
        organisationName = org.name || null;
      }
    }
    return { logo: shelter.logo || null, organisationLogo, organisationName };
  }

  async getAllLogos(shelterId?: string): Promise<{
    adminLogo: string | null;
    shelterLogo: string | null;
    organisationLogo: string | null;
  }> {
    const adminSettings = await this.adminSettingsRepo.findOne({
      where: { key: "default" },
    });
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
      const shelter = await this.shelterRepo.findOne({
        where: { id: shelterId },
      });
      if (shelter) {
        result.shelterLogo = shelter.logo || null;
        if (shelter.organisationId) {
          const org = await this.organisationRepo.findOne({
            where: { id: shelter.organisationId },
          });
          if (org?.isActive && org?.logo) result.organisationLogo = org.logo;
        }
      }
    }
    return result;
  }

  /**
   * Fetch an image server-side and return it as a base64 data URI.
   * - S3/CloudFront URLs: fetched via AWS SDK GetObjectCommand (works with private buckets)
   * - Local /uploads/ paths: read from disk
   */
  async proxyImageAsBase64(
    url: string,
  ): Promise<{ base64: string; mimeType: string } | null> {
    try {
      // Handle local file paths (legacy uploads not yet migrated to S3)
      if (url.startsWith("/uploads/") || url.startsWith("uploads/")) {
        const fs = await import("fs");
        const path = await import("path");
        const relativePart = url.startsWith("/") ? url.slice(1) : url;
        const localPath = path.join(process.cwd(), "public", relativePart);
        if (!fs.existsSync(localPath)) return null;
        const buffer = fs.readFileSync(localPath);
        const ext = path.extname(localPath).toLowerCase().replace(".", "");
        const mimeMap: Record<string, string> = {
          png: "image/png",
          jpg: "image/jpeg",
          jpeg: "image/jpeg",
          gif: "image/gif",
          webp: "image/webp",
          svg: "image/svg+xml",
        };
        const mimeType = mimeMap[ext] || "image/png";
        return {
          base64: `data:${mimeType};base64,${buffer.toString("base64")}`,
          mimeType,
        };
      }

      // Extract S3 key from CloudFront or S3 URL, then use GetObjectCommand
      let s3Key: string | null = null;
      if (this.cdnUrl && url.startsWith(this.cdnUrl)) {
        s3Key = url.replace(`${this.cdnUrl}/`, "");
      }
      const s3Match = url.match(/https?:\/\/[^/]+\.amazonaws\.com\/(.+)/);
      if (s3Match) s3Key = s3Match[1];

      if (s3Key) {
        const cmd = new GetObjectCommand({ Bucket: this.bucket, Key: s3Key });
        const response = await this.s3.send(cmd);
        const stream = response.Body as any;
        const mimeType = response.ContentType || "image/png";
        const chunks: Buffer[] = [];
        for await (const chunk of stream)
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        const buffer = Buffer.concat(chunks);
        return {
          base64: `data:${mimeType};base64,${buffer.toString("base64")}`,
          mimeType,
        };
      }

      // Fallback: plain HTTP fetch for non-S3 URLs
      const https = await import("https");
      const http = await import("http");
      const lib = url.startsWith("https") ? https : http;
      return new Promise((resolve) => {
        const req = lib.get(url, (res) => {
          const chunks: Buffer[] = [];
          const mimeType = (res.headers["content-type"] || "image/png")
            .split(";")[0]
            .trim();
          res.on("data", (chunk: Buffer) => chunks.push(chunk));
          res.on("end", () => {
            const buf = Buffer.concat(chunks);
            resolve({
              base64: `data:${mimeType};base64,${buf.toString("base64")}`,
              mimeType,
            });
          });
          res.on("error", () => resolve(null));
        });
        req.on("error", () => resolve(null));
        req.setTimeout(8000, () => {
          req.destroy();
          resolve(null);
        });
      });
    } catch (err: any) {
      this.logger.warn(`proxyImageAsBase64 failed for ${url}: ${err?.message}`);
      return null;
    }
  }
}
