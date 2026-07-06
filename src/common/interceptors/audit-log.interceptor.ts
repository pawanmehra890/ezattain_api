import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from "@nestjs/common";
import { Observable } from "rxjs";
import { tap } from "rxjs/operators";
import { Reflector } from "@nestjs/core";
import { DataSource } from "typeorm";
import { AuditLogsService } from "../../modules/audit-logs/audit-logs.service";
import {
  AUDIT_LOG_ACTION_KEY,
  AUDIT_LOG_MODULE_KEY,
  AUDIT_LOG_TABLE_KEY,
} from "../decorators/audit-log.decorator";

/**
 * Explicit route-segment → table-name overrides.
 * Add entries here when the URL route segment doesn't match the DB table name.
 *
 * Key   = URL segment after /api/ (e.g. "users", "auth-users")
 * Value = actual PostgreSQL table name
 */
const ROUTE_TABLE_OVERRIDES: Record<string, string> = {
  // --- Custom mapped modules ---
  "user": "auth_users",
  "users": "staff_users",                // /api/users → staff_users
  "employee": "auth_users",
  "employees": "auth_users",             // /api/employees → auth_users
  "auth": "auth_users",                  // /api/auth → auth_users
  "auth-users": "auth_users",
  "employee-invitations": "auth_users",  // /api/employee-invitations uses AuthUser repo
  "logo": "admin_settings",              // /api/logo → admin_settings
  "api-sync": "api_sync_logs",           // /api/api-sync → api_sync_logs
  "passes": "client_passes",             // /api/passes → client_passes
  "clients": "clients",
  // --- Nested paths mapped to their specific tables ---
  "emails": "work_order_emails",         // /api/work-orders/emails
  "categories": "work_order_categories", // /api/work-orders/categories

  // --- Standard kebab-to-snake case mappings (kept for explicit clarity) ---
  "check-in-check-out": "check_in_check_out",
  "work-orders": "work_orders",
  "night-rosters": "night_rosters",
  "day-reports": "day_reports",
  "month-reports": "month_reports",
  "leave-records": "leave_records",
  "member-plans": "member_plans",
  "departments": "departments",

};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  constructor(
    private readonly auditLogsService: AuditLogsService,
    private readonly reflector: Reflector,
    private readonly dataSource: DataSource,
  ) { }

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const method: string = req.method;

    // Only log mutating requests
    if (method === "GET") {
      return next.handle();
    }

    // --- Decorator metadata ---
    let action = this.reflector.get<string>(AUDIT_LOG_ACTION_KEY, context.getHandler());
    let module = this.reflector.get<string>(AUDIT_LOG_MODULE_KEY, context.getHandler());
    const decoratorTable = this.reflector.get<string>(AUDIT_LOG_TABLE_KEY, context.getHandler());

    if (!action) action = this.deriveAction(method);
    if (!module) module = this.deriveModule(req.route?.path);

    // Auto-detect table name (decorator > override map > auto-detect from entity metadata)
    const tableName = decoratorTable || this.resolveTable(req.route?.path);

    const userId: string | undefined = req.user?.userId;
    const username: string = req.user?.email || "System";
    const ipAddress: string =
      (req.headers["x-forwarded-for"] as string) || req.connection?.remoteAddress || "";
    const userAgent: string = req.headers["user-agent"] || "";

    // resource_id: pick the first UUID param, fallback to body.id
    const resourceId: string | undefined = this.extractResourceId(req);

    const url: string = req.originalUrl || req.url;

    // payload = request body + url params (sensitive fields redacted)
    const rawPayload: Record<string, any> = {
      ...(req.params && Object.keys(req.params).length ? { params: req.params } : {}),
      ...(req.body && Object.keys(req.body).length ? { body: req.body } : {}),
    };
    const payload = Object.keys(rawPayload).length
      ? JSON.parse(JSON.stringify(rawPayload))
      : null;
    if (payload) this.redactSensitiveData(payload);

    // Capture DB record BEFORE handler runs (for UPDATE, DELETE, and POST upserts)
    let beforePromise: Promise<Record<string, any> | null> = Promise.resolve(null);
    if (tableName) {
      if (resourceId) {
        beforePromise = this.fetchEntityById(tableName, resourceId);
      } else if (req.body?.enrollId) {
        // Fallback for endpoints that use enrollId instead of UUID (e.g. client update)
        const enrollIdVal = Array.isArray(req.body.enrollId) ? req.body.enrollId[0] : req.body.enrollId;
        if (enrollIdVal) {
          beforePromise = this.dataSource
            .query(`SELECT * FROM "${tableName}" WHERE "enrollId" = $1 LIMIT 1`, [String(enrollIdVal)])
            .then((rows) => rows?.[0] ?? null)
            .catch(() => null);
        }
      }
    }

    return new Observable((subscriber) => {
      beforePromise.then((beforeRecord) => {
        next
          .handle()
          .pipe(
            tap({
              next: async (responseBody) => {
                // response = what the API returned, sensitive fields redacted
                const safeResponse = responseBody
                  ? JSON.parse(JSON.stringify(responseBody))
                  : null;
                if (safeResponse) this.redactSensitiveData(safeResponse);

                let oldData: Record<string, any> | null = null;
                let newData: Record<string, any> | null = null;

                if (tableName) {
                  const newId = resourceId || beforeRecord?.id || this.extractIdFromResponse(responseBody);

                  if (method === "DELETE") {
                    // DELETE: old_data = the deleted record, new_data = null
                    oldData = beforeRecord;
                    newData = null;

                  } else if (beforeRecord && newId) {
                    // UPDATE or POST upsert: fetch after-state and diff with before
                    const afterRecord = await this.fetchEntityById(tableName, newId);
                    if (afterRecord) {
                      const { changedOld, changedNew } = this.diffRecords(beforeRecord, afterRecord);
                      oldData = Object.keys(changedOld).length ? changedOld : null;
                      newData = Object.keys(changedNew).length ? changedNew : null;
                    } else {
                      // The record existed before but not after. It was DELETED via POST/PUT
                      oldData = beforeRecord;
                      newData = null;
                    }

                  } else if (!beforeRecord && newId) {
                    // Pure CREATE: old_data = null, new_data = the new record
                    oldData = null;
                    const afterRecord = await this.fetchEntityById(tableName, newId);
                    newData = afterRecord;
                  }
                }

                this.auditLogsService
                  .create({
                    userId,
                    username,
                    action,
                    module,
                    resourceId,
                    method,
                    url,
                    oldData,
                    newData,
                    payload,
                    response: safeResponse,
                    ipAddress,
                    userAgent,
                  })
                  .catch((err) => console.error("❌ Failed to save audit log:", err));
              },

              error: (err) => {
                this.auditLogsService
                  .create({
                    userId,
                    username,
                    action,
                    module,
                    resourceId,
                    method,
                    url,
                    oldData: null,
                    newData: null,
                    payload,
                    response: { error: err?.message || "Unknown error" },
                    ipAddress,
                    userAgent,
                  })
                  .catch((e) =>
                    console.error("❌ Failed to save audit log (error path):", e),
                  );
              },
            }),
          )
          .subscribe(subscriber);
      });
    });
  }

  /**
   * Resolve the DB table name for a given route path.
   * Priority: decorator > explicit override map > auto-detect from entity metadata.
   */
  private resolveTable(routePath: string): string | null {
    if (!routePath) return null;

    const parts = routePath.split("/").filter(Boolean);
    const segment = parts[1] || parts[0]; // skip 'api' prefix
    if (!segment) return null;

    // 1. Check explicit override map first
    if (ROUTE_TABLE_OVERRIDES[segment]) {
      return ROUTE_TABLE_OVERRIDES[segment];
    }

    // 2. Normalize kebab-case to snake_case: 'work-orders' → 'work_orders'
    const normalized = segment.replace(/-/g, "_");

    // 3. Auto-detect from TypeORM entity metadata
    const match = this.dataSource.entityMetadatas.find(
      (meta) =>
        meta.tableName.toLowerCase() === normalized.toLowerCase() ||
        meta.tableName.toLowerCase() === segment.toLowerCase(),
    );

    return match?.tableName ?? null;
  }

  /**
   * Extract the resource ID from the request.
   * Strategy:
   *  1. Look for the first UUID-shaped value in req.params
   *  2. Fallback to req.body.id (for upsert-style POST routes)
   */
  private extractResourceId(req: any): string | undefined {
    // 1. Scan all route params for a UUID
    if (req.params && typeof req.params === "object") {
      for (const val of Object.values(req.params)) {
        if (typeof val === "string" && UUID_REGEX.test(val)) {
          return val;
        }
      }
    }

    // 2. Fallback: body.id (e.g. upsert POST that sends id in the body)
    if (req.body?.id && typeof req.body.id === "string" && UUID_REGEX.test(req.body.id)) {
      return req.body.id;
    }

    return undefined;
  }

  /**
   * Extract an entity ID from the response body.
   * Handles multiple response shapes:
   *   { id }
   *   { data: { id } }
   *   { user: { id } }, { shelter: { id } }, etc.
   */
  private extractIdFromResponse(responseBody: any): string | null {
    if (!responseBody || typeof responseBody !== "object") return null;

    // Recursive search to handle nested responses like { localDatabase: { user: { id: "..." } } }
    const findId = (obj: any, depth: number = 0): string | null => {
      if (!obj || typeof obj !== "object" || depth > 3) return null;
      if (obj.id && UUID_REGEX.test(obj.id)) return obj.id;
      if (obj.data?.id && UUID_REGEX.test(obj.data.id)) return obj.data.id;

      for (const key of Object.keys(obj)) {
        const val = obj[key];
        if (val && typeof val === "object") {
          if (Array.isArray(val)) {
            for (const item of val) {
              const id = findId(item, depth + 1);
              if (id) return id;
            }
          } else {
            const id = findId(val, depth + 1);
            if (id) return id;
          }
        }
      }
      return null;
    };

    return findId(responseBody);
  }

  /**
   * Returns only the columns that changed between two DB records.
   * changedOld = { col: oldValue }  (the values BEFORE the change)
   * changedNew = { col: newValue }  (the values AFTER the change)
   */
  private diffRecords(
    before: Record<string, any>,
    after: Record<string, any>,
  ): { changedOld: Record<string, any>; changedNew: Record<string, any> } {
    const changedOld: Record<string, any> = {};
    const changedNew: Record<string, any> = {};

    const allKeys = new Set([...Object.keys(before), ...Object.keys(after)]);

    for (const key of allKeys) {
      // Skip auto-managed timestamps — they always differ
      if (["updatedAt", "updated_at", "createdAt", "created_at"].includes(key)) continue;

      const oldVal = JSON.stringify(before[key]);
      const newVal = JSON.stringify(after[key]);

      if (oldVal !== newVal) {
        changedOld[key] = before[key];
        changedNew[key] = after[key];
      }
    }

    return { changedOld, changedNew };
  }

  /** Fetch a single row from any table by its 'id' column */
  private async fetchEntityById(
    tableName: string,
    id: string,
  ): Promise<Record<string, any> | null> {
    try {
      const rows = await this.dataSource.query(
        `SELECT * FROM "${tableName}" WHERE id = $1 LIMIT 1`,
        [id],
      );
      return rows?.[0] ?? null;
    } catch (e) {
      console.error(`❌ AuditLog: fetchEntityById failed for table="${tableName}" id="${id}"`, e);
      return null;
    }
  }

  private deriveAction(method: string): string {
    switch (method) {
      case "POST": return "CREATE";
      case "PUT":
      case "PATCH": return "UPDATE";
      case "DELETE": return "DELETE";
      default: return method;
    }
  }

  private deriveModule(path: string): string {
    if (!path) return "UNKNOWN";
    const parts = path.split("/").filter(Boolean);
    const seg = parts[1] || parts[0] || "UNKNOWN";
    return seg.toUpperCase().replace(/-/g, "_");
  }

  private redactSensitiveData(data: any) {
    if (!data || typeof data !== "object") return;
    const sensitiveKeys = ["password", "token", "refreshtoken", "accesstoken", "otp", "secret"];
    for (const key of Object.keys(data)) {
      if (sensitiveKeys.some((k) => key.toLowerCase().includes(k))) {
        data[key] = "***REDACTED***";
      } else if (typeof data[key] === "object" && data[key] !== null) {
        this.redactSensitiveData(data[key]);
      }
    }
  }
}
