import { Injectable, Logger, BadRequestException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { NightRoster } from "./entities/night-roster.entity";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { UploadNightRosterDto } from "./dto/upload-night-roster.dto";

@Injectable()
export class NightRostersService {
  private readonly logger = new Logger(NightRostersService.name);
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly cdnUrl: string;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(NightRoster)
    private readonly nightRosterRepository: Repository<NightRoster>,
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
      `S3 storage ready for Night Rosters — bucket: ${this.bucket}, CDN: ${this.cdnUrl}`,
    );
  }

  /**
   * Helper to upload a Buffer to AWS S3.
   */
  private async uploadBufferToS3(
    buffer: Buffer,
    folder: string,
    filename: string,
    mimeType = "application/pdf",
  ): Promise<string> {
    const extMatch = filename.match(/\.([^.]+)$/);
    const ext = extMatch ? extMatch[1] : "pdf";
    const baseName = filename.replace(/\.[^.]+$/, "");
    const cleanBaseName = baseName.replace(/[^a-zA-Z0-9-_]/g, "_");
    const key = `${folder}/${cleanBaseName}-${Date.now()}.${ext}`;

    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
      }),
    );

    const url = `${this.cdnUrl}/${key}`;
    this.logger.log(`Uploaded Night Roster to S3: ${key} → ${url}`);
    return url;
  }

  /**
   * Upload a Night Roster PDF using multipart file upload (Multer).
   */
  async uploadRosterFile(
    file: any,
    companyId: string,
    shelterId?: string,
    uploadedBy?: string,
  ): Promise<NightRoster> {
    if (!file) {
      throw new BadRequestException("No file uploaded");
    }

    if (file.mimetype !== "application/pdf") {
      throw new BadRequestException("Only PDF files are allowed");
    }

    // Upload to S3 under the folder 'night-rosters'
    const fileUrl = await this.uploadBufferToS3(
      file.buffer,
      "night-rosters",
      file.originalname,
      file.mimetype,
    );

    // Save metadata to database
    const roster = this.nightRosterRepository.create({
      companyId,
      shelterId,
      fileUrl,
      fileName: file.originalname,
      uploadedBy,
    });

    return this.nightRosterRepository.save(roster);
  }

  /**
   * Upload a Night Roster PDF using base64 payload.
   */
  async uploadRosterBase64(
    dto: UploadNightRosterDto,
    companyId: string,
    uploadedBy?: string,
  ): Promise<NightRoster> {
    const { file, fileName, shelterId } = dto;

    if (!file?.trim()) {
      throw new BadRequestException("File content is required");
    }

    const base64Data = file.includes(",")
      ? file.split(",")[1]
      : file.replace(/^data:.*;base64,/, "");

    const buffer = Buffer.from(base64Data, "base64");

    // Detect mime type from data URL if present, otherwise default to application/pdf
    const mimeMatch = file.match(/^data:([^;]+);base64,/);
    const mimeType = mimeMatch ? mimeMatch[1] : "application/pdf";

    if (mimeType !== "application/pdf") {
      throw new BadRequestException("Only PDF files are allowed");
    }

    // Upload to S3 under the folder 'night-rosters'
    const fileUrl = await this.uploadBufferToS3(
      buffer,
      "night-rosters",
      fileName,
      mimeType,
    );

    // Save metadata to database
    const roster = this.nightRosterRepository.create({
      companyId,
      shelterId,
      fileUrl,
      fileName,
      uploadedBy,
    });

    return this.nightRosterRepository.save(roster);
  }

  /**
   * Retrieve night rosters for a given company (and optionally filtered by shelter).
   */
  async getRosters(
    companyId: string,
    shelterId?: string,
  ): Promise<NightRoster[]> {
    const queryBuilder = this.nightRosterRepository
      .createQueryBuilder("roster")
      .where("roster.companyId = :companyId", { companyId })
      .orderBy("roster.createdAt", "DESC");

    if (shelterId) {
      queryBuilder.andWhere("roster.shelterId = :shelterId", { shelterId });
    }

    return queryBuilder.getMany();
  }
}
