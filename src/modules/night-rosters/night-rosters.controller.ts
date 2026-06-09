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
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { NightRostersService } from "./night-rosters.service";
import { UploadNightRosterDto } from "./dto/upload-night-roster.dto";

@ApiTags("Night Rosters")
@ApiBearerAuth()
@Controller("night-rosters")
@UseGuards(JwtAuthGuard)
export class NightRostersController {
  constructor(private readonly nightRostersService: NightRostersService) {}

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
