import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from "@nestjs/common";
import { Observable } from "rxjs";
import { map } from "rxjs/operators";
import { sanitizeApiResponseMessages } from "../utils/message.utils";

export interface Response<T> {
  statusCode: number;
  message: string;
  data: T;
}

function getResourceNameFromUrl(url: string, routePath?: string): string | null {
  const pathToCheck = (routePath || url || "").split("?")[0].toLowerCase();
  
  if (pathToCheck.includes("/work-orders/emails")) {
    return "Work order email";
  }
  if (pathToCheck.includes("/work-orders/categories")) {
    return "Category";
  }
  if (pathToCheck.includes("/work-orders")) {
    return "Work order";
  }
  if (pathToCheck.includes("/admin-notifications")) {
    return "Admin notification";
  }
  if (pathToCheck.includes("/employee-invitations")) {
    return "Employee invitation";
  }
  if (pathToCheck.includes("/department-master")) {
    return "Department master";
  }
  if (pathToCheck.includes("/day-reports")) {
    return "Day report";
  }
  if (pathToCheck.includes("/month-reports")) {
    return "Month report";
  }
  if (pathToCheck.includes("/night-rosters")) {
    return "Night roster";
  }
  if (pathToCheck.includes("/check-in-check-out")) {
    return "Check-in/check-out record";
  }
  if (pathToCheck.includes("/member-plans")) {
    return "Member plan";
  }
  if (pathToCheck.includes("/leave-records")) {
    return "Leave record";
  }
  if (pathToCheck.includes("/organisations")) {
    return "Organisation";
  }
  if (pathToCheck.includes("/shelters")) {
    return "Facility";
  }
  if (pathToCheck.includes("/departments")) {
    return "Department";
  }
  if (pathToCheck.includes("/employees")) {
    return "Employee";
  }
  if (pathToCheck.includes("/devices")) {
    return "Device";
  }
  if (pathToCheck.includes("/rooms")) {
    return "Room";
  }
  if (pathToCheck.includes("/clients")) {
    return "Client";
  }
  if (pathToCheck.includes("/users")) {
    return "User";
  }
  if (pathToCheck.includes("/coupons")) {
    return "Coupon";
  }
  if (pathToCheck.includes("/passes")) {
    return "Pass";
  }
  if (pathToCheck.includes("/announcements")) {
    return "Announcement";
  }
  if (pathToCheck.includes("/roles")) {
    return "Role";
  }
  if (pathToCheck.includes("/attendance")) {
    return "Attendance";
  }
  if (pathToCheck.includes("/menus")) {
    return "Menu";
  }
  if (pathToCheck.includes("/logo")) {
    return "Logo";
  }

  return null;
}

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<
  T,
  Response<T>
> {
  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<Response<T>> {
    const httpContext = context.switchToHttp();
    const request = httpContext.getRequest();
    const response = httpContext.getResponse();

    return next.handle().pipe(
      map((data) => {
        let message = "Success";
        
        // 1. Check if the handler data contains a custom message
        if (data && typeof data === "object" && !Array.isArray(data)) {
          if ("message" in data && typeof data.message === "string") {
            message = data.message;
          }
        }

        // 2. If the message is generic, try to generate a resource-specific message
        // for write operations (POST, PUT, PATCH, DELETE)
        if (
          (message === "Success" || message === "Request has been completed successfully") &&
          ["POST", "PATCH", "PUT", "DELETE"].includes(request.method)
        ) {
          const resourceName = getResourceNameFromUrl(request.url, request.route?.path);
          if (resourceName) {
            if (request.method === "POST") {
              message = `${resourceName} created successfully`;
            } else if (request.method === "PATCH" || request.method === "PUT") {
              message = `${resourceName} updated successfully`;
            } else if (request.method === "DELETE") {
              message = `${resourceName} deleted successfully`;
            }
          }
        }

        return sanitizeApiResponseMessages({
          statusCode: response.statusCode,
          message,
          data,
        });
      }),
    );
  }
}
