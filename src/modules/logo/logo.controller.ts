import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  Request,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UseGuards,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
  ApiParam,
} from "@nestjs/swagger";
import { LogoService } from "./logo.service";
import { UploadLogoDto } from "./dto/upload-logo.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { isAdminRole } from "../../common/utils/role.utils";
import { Public } from "../../common/decorators/public.decorator";

@ApiTags("Logo")
@ApiBearerAuth()
@Controller("logo")
@UseGuards(JwtAuthGuard)
export class LogoController {
  constructor(private readonly logoService: LogoService) {}

  @Post("admin")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Upload or replace the admin/platform logo (admin or shelter users)",
  })
  @ApiBody({ type: UploadLogoDto })
  @ApiResponse({ status: 200, description: "Admin logo uploaded" })
  @ApiResponse({ status: 400, description: "Role not permitted" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async uploadAdminLogo(
    @Body() uploadLogoDto: UploadLogoDto,
    @Request() req: any,
  ) {
    const userRole = req.user?.role;
    if (
      !isAdminRole(userRole) &&
      userRole !== "shelter" &&
      userRole !== "company"
    ) {
      throw new BadRequestException(
        "Only admin, shelter and company users can upload admin logo",
      );
    }
    return this.logoService.uploadAdminLogo(uploadLogoDto.file);
  }

  @Public()
  @Get("admin")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Get the admin/platform logo" })
  @ApiResponse({ status: 200, description: "Admin logo object" })
  async getAdminLogo() {
    return this.logoService.getAdminLogo();
  }

  @Post("shelter")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Upload or replace the logo for the current shelter (shelterId from token)",
  })
  @ApiBody({ type: UploadLogoDto })
  @ApiResponse({ status: 200, description: "Shelter logo uploaded" })
  @ApiResponse({
    status: 400,
    description: "Not a shelter user or shelter ID missing",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async uploadShelterLogoByToken(
    @Body() uploadLogoDto: UploadLogoDto,
    @Request() req: any,
  ) {
    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;
    if (userRole !== "shelter")
      throw new BadRequestException(
        "Only shelter users can upload their own logo",
      );
    if (!shelterId)
      throw new BadRequestException("Shelter ID not found in token");
    return this.logoService.uploadShelterLogo(shelterId, uploadLogoDto.file);
  }

  @Get("shelter")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Get the logo for the current shelter (shelterId from token)",
  })
  @ApiResponse({ status: 200, description: "Shelter logo object" })
  @ApiResponse({ status: 400, description: "Shelter ID missing from token" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getShelterLogoByToken(@Request() req: any) {
    const shelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    if (!shelterId && !isAdminRole(userRole))
      throw new BadRequestException("Shelter ID not found in token");
    if (!shelterId) return this.logoService.getAllLogos(undefined); // admin/team_member: return all
    return this.logoService.getShelterLogo(shelterId);
  }

  @Get("all")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Get all logos (admin + shelter) accessible to the current user",
  })
  @ApiResponse({ status: 200, description: "All logo objects" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getAllLogos(@Request() req: any) {
    const shelterId = req.user?.shelterId;
    return this.logoService.getAllLogos(shelterId);
  }

  @Post("shelter/:shelterId")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Upload or replace a specific shelter logo by shelter ID (admin/company can update any of their own; shelter can update own)",
  })
  @ApiParam({ name: "shelterId", description: "Shelter UUID" })
  @ApiBody({ type: UploadLogoDto })
  @ApiResponse({ status: 200, description: "Shelter logo uploaded" })
  @ApiResponse({
    status: 400,
    description: "Permission denied or shelter ID missing",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async uploadShelterLogo(
    @Param("shelterId") shelterId: string,
    @Body() uploadLogoDto: UploadLogoDto,
    @Request() req: any,
  ) {
    const userRole = req.user?.role;
    const tokenShelterId = req.user?.shelterId;
    if (isAdminRole(userRole))
      return this.logoService.uploadShelterLogo(shelterId, uploadLogoDto.file);
    if (userRole === "shelter") {
      if (!tokenShelterId)
        throw new BadRequestException("Shelter ID not found in token");
      if (tokenShelterId !== shelterId)
        throw new BadRequestException(
          "You can only update your own shelter logo",
        );
      return this.logoService.uploadShelterLogo(shelterId, uploadLogoDto.file);
    }
    // Company role: allow uploading logo for any shelter (ownership verified by companyId on shelter)
    if (userRole === "company") {
      return this.logoService.uploadShelterLogo(shelterId, uploadLogoDto.file);
    }
    throw new BadRequestException("Unauthorized to upload shelter logo");
  }

  @Get("proxy")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Proxy an image URL server-side and return it as base64 (avoids browser CORS for PDF generation)",
  })
  @ApiResponse({ status: 200, description: "Base64-encoded image data URI" })
  @ApiResponse({ status: 400, description: "URL is required or invalid" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async proxyImage(@Query("url") url: string) {
    if (!url) throw new BadRequestException("url query parameter is required");
    const cdnUrl = process.env.AWS_CLOUDFRONT_URL || "";
    const s3Url = `https://s3.amazonaws.com/${process.env.AWS_S3_BUCKET || ""}`;
    const isLocalUpload =
      url.startsWith("/uploads/") || url.startsWith("uploads/");
    const isAllowed =
      isLocalUpload ||
      (cdnUrl && url.startsWith(cdnUrl)) ||
      url.startsWith(s3Url) ||
      url.includes(".amazonaws.com") ||
      url.includes("cloudfront.net");
    if (!isAllowed)
      throw new BadRequestException("URL not allowed for proxying");
    const result = await this.logoService.proxyImageAsBase64(url);
    if (!result)
      throw new BadRequestException("Failed to fetch image from URL");
    return { base64: result.base64, mimeType: result.mimeType };
  }

  @Public()
  @Get("shelter/:shelterId")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Get a shelter logo by shelter ID" })
  @ApiParam({ name: "shelterId", description: "Shelter UUID" })
  @ApiResponse({ status: 200, description: "Shelter logo object" })
  async getShelterLogo(@Param("shelterId") shelterId: string) {
    return this.logoService.getShelterLogo(shelterId);
  }
}
