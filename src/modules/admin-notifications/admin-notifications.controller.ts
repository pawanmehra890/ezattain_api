import {
  Controller,
  Get,
  Patch,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  ForbiddenException,
  BadRequestException,
  Request,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { isAdminRole } from "../../common/utils/role.utils";
import { AdminNotificationsService } from "./admin-notifications.service";

@ApiTags("Admin Notifications")
@ApiBearerAuth()
@Controller("admin-notifications")
@UseGuards(JwtAuthGuard)
export class AdminNotificationsController {
  constructor(
    private readonly adminNotificationsService: AdminNotificationsService,
  ) {}

  private assertAdmin(req: any) {
    if (!isAdminRole(req.user?.role, req.user?.customRole)) {
      throw new ForbiddenException("Only admin users can access notifications");
    }
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "List admin notifications (admin only)" })
  @ApiQuery({ name: "page", required: false, example: 1 })
  @ApiQuery({ name: "limit", required: false, example: 20 })
  @ApiResponse({ status: 200, description: "Paginated notifications list" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 403, description: "Forbidden" })
  async findAll(
    @Request() req: any,
    @Query("page") pageParam?: string,
    @Query("limit") limitParam?: string,
  ) {
    this.assertAdmin(req);

    const page = parseInt(pageParam || "1", 10);
    const limit = parseInt(limitParam || "20", 10);
    if (page < 1 || limit < 1) {
      throw new BadRequestException("Page and limit must be positive numbers");
    }

    return this.adminNotificationsService.findAll(page, limit);
  }

  @Get("unread-count")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Get unread notification count (admin only)" })
  @ApiResponse({ status: 200, description: "Unread count" })
  async getUnreadCount(@Request() req: any) {
    this.assertAdmin(req);
    const count = await this.adminNotificationsService.getUnreadCount();
    return {
      statusCode: 200,
      success: true,
      message: "Unread count fetched successfully",
      data: { count },
    };
  }

  @Patch("read-all")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Mark all notifications as read (admin only)" })
  @ApiResponse({ status: 200, description: "All notifications marked as read" })
  async markAllAsRead(@Request() req: any) {
    this.assertAdmin(req);
    return this.adminNotificationsService.markAllAsRead();
  }

  @Patch(":id/read")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Mark a notification as read (admin only)" })
  @ApiParam({ name: "id", description: "Notification UUID" })
  @ApiResponse({ status: 200, description: "Notification marked as read" })
  @ApiResponse({ status: 404, description: "Notification not found" })
  async markAsRead(@Request() req: any, @Param("id") id: string) {
    this.assertAdmin(req);
    return this.adminNotificationsService.markAsRead(id);
  }
}
