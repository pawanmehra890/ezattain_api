import { Injectable, Logger, BadRequestException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Between, In, Repository } from "typeorm";
import { NightRoster } from "./entities/night-roster.entity";
import { NightRosterSnapshot } from "./entities/night-roster-snapshot.entity";
import { Room } from "../rooms/entities/room.entity";
import { BedAssignmentHistory } from "../rooms/entities/bed-assignment-history.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { StaffUser } from "../users/entities/user.entity";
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
    @InjectRepository(NightRosterSnapshot)
    private readonly nightRosterSnapshotRepository: Repository<NightRosterSnapshot>,
    @InjectRepository(Room)
    private readonly roomRepo: Repository<Room>,
    @InjectRepository(BedAssignmentHistory)
    private readonly historyRepo: Repository<BedAssignmentHistory>,
    @InjectRepository(Shelter)
    private readonly shelterRepo: Repository<Shelter>,
    @InjectRepository(StaffUser)
    private readonly staffUserRepo: Repository<StaffUser>,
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

  async syncNightRoster(
    companyId: string,
    shelterId?: string,
    createdBy?: string,
  ): Promise<NightRosterSnapshot> {
    const now = new Date();
    const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const roomQuery = this.roomRepo.createQueryBuilder("r").where(
      "r.deletedAt IS NULL",
    );
    if (shelterId) {
      roomQuery.andWhere("r.shelterId = :shelterId", { shelterId });
    } else if (companyId) {
      roomQuery.andWhere("r.companyId = :companyId", { companyId });
    }
    const rooms = await roomQuery.getMany();

    const shelterIds = Array.from(
      new Set(rooms.map((room) => room.shelterId).filter(Boolean)),
    );

    const historyWhere: any = {
      action: "assigned",
      createdAt: Between(since, now),
    };
    if (shelterId) {
      historyWhere.shelterId = shelterId;
    } else if (shelterIds.length > 0) {
      historyWhere.shelterId = In(shelterIds);
    }

    const historyRows = await this.historyRepo.find({
      where: historyWhere,
      order: { createdAt: "ASC" },
    });

    const roomById = new Map(rooms.map((room) => [room.id, room]));
    const shelters = shelterIds.length
      ? await this.shelterRepo.findBy({ id: In(shelterIds) })
      : [];
    const shelterById = new Map(shelters.map((shelter) => [shelter.id, shelter]));

    const userIds = Array.from(
      new Set(historyRows.map((row) => String(row.enrollId)).filter(Boolean)),
    );
    const users = userIds.length
      ? await this.staffUserRepo.find({
        where: { enrollId: In(userIds) },
      })
      : [];
    const userByEnroll = new Map(users.map((user) => [String(user.enrollId), user]));

    const assignments = historyRows.map((row) => {
      const room = roomById.get(row.roomId);
      const shelter = row.shelterId
        ? shelterById.get(row.shelterId)
        : room?.shelterId
          ? shelterById.get(room.shelterId)
          : undefined;
      const bed = room?.beds?.find((b: any) => b.bedNumber === row.bedNumber);
      const user = userByEnroll.get(String(row.enrollId));
      const status = bed
        ? bed.assignedUserId
          ? "occupied"
          : bed.status || "vacant"
        : "occupied";
      return {
        roomId: row.roomId,
        roomNumber: row.roomNumber,
        facilityName: shelter?.name || null,
        unitBed: `${row.roomNumber}/${row.bedNumber}`,
        bedNumber: row.bedNumber,
        floor: room?.floor ?? null,
        status,
        clientName: row.clientName ?? null,
        caresId: user?.icCard || null,
        enrollId: row.enrollId,
        shelterId: row.shelterId,
        assignedAt: row.createdAt,
      };
    });

    const dedupedAssignments = Array.from(
      assignments
        .reduce((map, assignment) => {
          const key = `${assignment.roomId}:${assignment.bedNumber}`;
          const existing = map.get(key);
          if (!existing || new Date(assignment.assignedAt) > new Date(existing.assignedAt)) {
            map.set(key, assignment);
          }
          return map;
        }, new Map<string, any>())
        .values(),
    );

    const snapshotData = {
      type: "assigned_24h",
      generatedAt: now.toISOString(),
      totalAssignments: dedupedAssignments.length,
      assignments: dedupedAssignments,
    };

    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const dayEnd = new Date(dayStart);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

    const snapshotWhere: any = {
      companyId,
      snapshotAt: Between(dayStart.toISOString(), dayEnd.toISOString()),
    };

    if (shelterId) {
      snapshotWhere.shelterId = shelterId;
    }

    let snapshot = await this.nightRosterSnapshotRepository.findOne({
      where: snapshotWhere,
    });

    if (snapshot) {
      snapshot.snapshotAt = now;
      snapshot.data = snapshotData;
      snapshot.createdBy = createdBy;
      return this.nightRosterSnapshotRepository.save(snapshot);
    }

    snapshot = this.nightRosterSnapshotRepository.create({
      companyId,
      shelterId,
      snapshotAt: now,
      data: snapshotData,
      createdBy,
    });

    return this.nightRosterSnapshotRepository.save(snapshot);
  }

  async getSnapshots(
    companyId: string,
    shelterId?: string,
    startDate?: string,
    endDate?: string,
  ): Promise<NightRosterSnapshot[]> {
    const qb = this.nightRosterSnapshotRepository
      .createQueryBuilder("snapshot")
      .where("snapshot.companyId = :companyId", { companyId })
      .orderBy("snapshot.snapshotAt", "DESC");

    if (shelterId) {
      qb.andWhere("snapshot.shelterId = :shelterId", { shelterId });
    }
    if (startDate) {
      qb.andWhere("snapshot.snapshotAt >= :startDate", {
        startDate: `${startDate}T00:00:00Z`,
      });
    }
    if (endDate) {
      const endDatePlusOne = new Date(`${endDate}T00:00:00Z`);
      endDatePlusOne.setUTCDate(endDatePlusOne.getUTCDate() + 1);
      qb.andWhere("snapshot.snapshotAt < :endDate", {
        endDate: endDatePlusOne.toISOString(),
      });
    }

    return qb.getMany();
  }
}
