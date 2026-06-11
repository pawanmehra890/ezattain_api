import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiConsumes,
  ApiBody,
  ApiQuery,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { NightRostersService } from "./night-rosters.service";
import { UploadNightRosterDto } from "./dto/upload-night-roster.dto";

@ApiTags("Night Rosters")
@ApiBearerAuth()
@Controller("night-rosters")
@UseGuards(JwtAuthGuard)
export class NightRostersController {
  constructor(private readonly nightRostersService: NightRostersService) { }

  @Post("upload")
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor("file"))
  @ApiOperation({
    summary:
      "Upload a night roster PDF (supports multipart/form-data or base64 JSON payload)",
  })
  @ApiConsumes("multipart/form-data", "application/json")
  @ApiBody({
    description: "Upload PDF file or base64 string",
    required: true,
    schema: {
      type: "object",
      properties: {
        file: {
          type: "string",
          format: "binary",
          description:
            "PDF file to upload (for multipart/form-data) OR base64 string (for JSON)",
        },
        fileName: {
          type: "string",
          description:
            "Original name of the file (required if uploading via base64 JSON)",
        },
        shelterId: {
          type: "string",
          format: "uuid",
          description: "Optional Shelter ID to associate the roster with",
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: "Night roster uploaded successfully",
  })
  @ApiResponse({
    status: 400,
    description: "Invalid upload payload or file type",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async uploadRoster(
    @Req() req: any,
    @UploadedFile() file?: any,
    @Body() dto?: UploadNightRosterDto,
  ) {
    const userId = req.user?.userId;
    const companyId =
      req.user?.role === "company" ? userId : req.user?.companyId;

    if (!companyId) {
      throw new BadRequestException("Company ID not found in token");
    }

    // 1. Multipart/form-data Multer file upload
    if (file) {
      const shelterId = req.body?.shelterId || dto?.shelterId;
      return this.nightRostersService.uploadRosterFile(
        file,
        companyId,
        shelterId,
        userId,
      );
    }

    // 2. Base64 JSON upload fallback
    if (dto && dto.file) {
      return this.nightRostersService.uploadRosterBase64(
        dto,
        companyId,
        userId,
      );
    }

    throw new BadRequestException("Roster file or base64 data is required");
  }

  @Post("sync")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Sync latest 24-hour bed assignment data into the night roster snapshot table",
  })
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        shelterId: {
          type: "string",
          format: "uuid",
          description: "Optional shelter ID to limit the sync to one facility",
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: "Night roster snapshot created successfully",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async syncNightRoster(
    @Req() req: any,
    @Body("shelterId") shelterId?: string,
  ) {
    const userId = req.user?.userId;
    const companyId =
      req.user?.role === "company" ? userId : req.user?.companyId;

    if (!companyId) {
      throw new BadRequestException("Company ID not found in token");
    }

    return this.nightRostersService.syncNightRoster(
      companyId,
      shelterId,
      userId,
    );
  }

  @Get("snapshots")
  @ApiOperation({
    summary:
      "Get night roster snapshots for the user's company (optional shelter/date filters)",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter snapshots by shelter ID",
  })
  @ApiQuery({
    name: "startDate",
    required: false,
    description: "Filter snapshots created on or after this date (YYYY-MM-DD)",
  })
  @ApiQuery({
    name: "endDate",
    required: false,
    description: "Filter snapshots created on or before this date (YYYY-MM-DD)",
  })
  @ApiResponse({ status: 200, description: "List of night roster snapshots" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getSnapshots(
    @Req() req: any,
    @Query("shelterId") shelterId?: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
  ) {
    const userId = req.user?.userId;
    const companyId =
      req.user?.role === "company" ? userId : req.user?.companyId;

    if (!companyId) {
      throw new BadRequestException("Company ID not found in token");
    }

    const snapshots = await this.nightRostersService.getSnapshots(
      companyId,
      shelterId,
      startDate,
      endDate,
    );

    return snapshots.map((snapshot) => ({
      createdAt: snapshot.createdAt,
      assignments: (snapshot.data?.assignments || []).map((assignment: any) => ({
        facilityName: (assignment.facilityName ?? assignment.facility) || null,
        unitBed: assignment.unitBed || `${assignment.roomNumber || ""}/${assignment.bedNumber || ""}`.replace(/^\/|\/$/, ""),
        floor: assignment.floor ?? null,
        status: assignment.status ?? null,
        clientName: assignment.clientName ?? null,
        caresId: assignment.caresId ?? null,
      })),
    }));
  }

  @Get()
  @ApiOperation({
    summary:
      "Get all night rosters for the user's company (supports optional shelter filter)",
  })
  @ApiResponse({ status: 200, description: "List of night rosters" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getRosters(@Req() req: any, @Query("shelterId") shelterId?: string) {
    const userId = req.user?.userId;
    const companyId =
      req.user?.role === "company" ? userId : req.user?.companyId;

    if (!companyId) {
      throw new BadRequestException("Company ID not found in token");
    }

    return this.nightRostersService.getRosters(companyId, shelterId);
  }
}
