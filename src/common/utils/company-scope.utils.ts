import { In, ObjectLiteral, Repository, SelectQueryBuilder } from "typeorm";
import { isAdminRole } from "./role.utils";
import { Shelter } from "../../modules/shelters/entities/shelter.entity";

/** JWT user fields used to resolve company_id on insert. */
export type JwtUserLike = { role?: string; userId?: string };

/** List/access filters for company role: companyId from JWT; optional shelterId from query. */
export interface CompanyListScope {
  companyId?: string;
  shelterId?: string;
}

/** Company role: shelterId param optional; companyId always from logged-in user. */
export function resolveCompanyListScope(
  userRole: string | undefined,
  userId: string | undefined,
  shelterIdParam?: string,
): CompanyListScope {
  if (userRole !== "company" || !userId) {
    return shelterIdParam ? { shelterId: shelterIdParam } : {};
  }
  return {
    companyId: userId,
    ...(shelterIdParam ? { shelterId: shelterIdParam } : {}),
  };
}

/** Admin / company / shelter list scope for GET endpoints with optional shelterId query. */
export function resolveListScope(
  userRole: string | undefined,
  userId: string | undefined,
  tokenShelterId: string | undefined,
  shelterIdParam?: string,
): CompanyListScope {
  if (isAdminRole(userRole)) {
    return shelterIdParam ? { shelterId: shelterIdParam } : {};
  }
  if (userRole === "company") {
    return resolveCompanyListScope(userRole, userId, shelterIdParam);
  }
  const shelterId = tokenShelterId || shelterIdParam;
  return shelterId ? { shelterId } : {};
}

export function applyCompanyScopeToQueryBuilder<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  alias: string,
  scope: CompanyListScope,
): void {
  if (scope.companyId && scope.shelterId) {
    qb.andWhere(`${alias}.companyId = :companyId`, {
      companyId: scope.companyId,
    });
    qb.andWhere(`${alias}.shelterId = :shelterId`, {
      shelterId: scope.shelterId,
    });
  } else if (scope.companyId) {
    qb.andWhere(`${alias}.companyId = :companyId`, {
      companyId: scope.companyId,
    });
  } else if (scope.shelterId) {
    qb.andWhere(`${alias}.shelterId = :shelterId`, {
      shelterId: scope.shelterId,
    });
  }
}

/** Scope list queries for rows linked via shelterId (rooms, devices, work orders, etc.). */
export function applyShelterLinkedCompanyScopeToQueryBuilder<
  T extends ObjectLiteral,
>(qb: SelectQueryBuilder<T>, alias: string, scope: CompanyListScope): void {
  const shelterCol = `${alias}."shelterId"`;

  if (scope.companyId && scope.shelterId) {
    qb.andWhere(`${shelterCol} = :scopeShelterId`, {
      scopeShelterId: scope.shelterId,
    });
    qb.andWhere(
      `${shelterCol} IN (SELECT s.id::text FROM shelters s WHERE s.company_id::text = :scopeCompanyId AND s."isDeleted" = false)`,
      { scopeCompanyId: scope.companyId, scopeShelterId: scope.shelterId },
    );
    return;
  }

  if (scope.companyId) {
    qb.andWhere(
      `${shelterCol} IN (SELECT s.id::text FROM shelters s WHERE s.company_id::text = :scopeCompanyId AND s."isDeleted" = false)`,
      { scopeCompanyId: scope.companyId },
    );
    return;
  }

  if (scope.shelterId) {
    qb.andWhere(`${shelterCol} = :scopeShelterId`, {
      scopeShelterId: scope.shelterId,
    });
  }
}

export function buildCompanyScopeWhere(
  scope: CompanyListScope,
): Record<string, string> {
  const where: Record<string, string> = {};
  if (scope.companyId) where.companyId = scope.companyId;
  if (scope.shelterId) where.shelterId = scope.shelterId;
  return where;
}

export function mergeCompanyScopeWhere(
  base: Record<string, unknown>,
  scope: CompanyListScope,
): Record<string, unknown> {
  return { ...base, ...buildCompanyScopeWhere(scope) };
}

/**
 * Resolve company_id for new rows:
 * - company role → logged-in user id
 * - otherwise → shelter.company_id when shelterId is known
 */
export async function resolveCompanyIdForInsert(
  shelterRepo: Repository<Shelter>,
  user?: JwtUserLike,
  shelterId?: string,
): Promise<string | undefined> {
  if (user?.role === "company" && user.userId) return user.userId;
  if (shelterId) {
    const shelter = await shelterRepo.findOne({
      where: { id: shelterId },
      select: ["id", "companyId"],
    });
    return shelter?.companyId ?? undefined;
  }
  return undefined;
}

/** Map shelter id → company_id for bulk inserts (sync / bulk create). */
export async function buildShelterCompanyIdMap(
  shelterRepo: Repository<Shelter>,
  shelterIds: string[],
): Promise<Map<string, string>> {
  const ids = [...new Set(shelterIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const shelters = await shelterRepo.find({
    where: { id: In(ids) },
    select: ["id", "companyId"],
  });
  return new Map(
    shelters.filter((s) => s.companyId).map((s) => [s.id, s.companyId!]),
  );
}

export function withCompanyId<T extends object>(
  data: T,
  companyId?: string,
): T {
  if (!companyId) return data;
  return { ...data, companyId };
}

/** Attach company_id from shelterId when present on the payload. */
export async function enrichWithCompanyIdFromShelter<T extends object>(
  shelterRepo: Repository<Shelter>,
  data: T,
  user?: JwtUserLike,
  shelterCompanyMap?: Map<string, string>,
): Promise<T & { companyId?: string }> {
  const shelterId = (data as { shelterId?: string }).shelterId;
  const companyId =
    (await resolveCompanyIdForInsert(shelterRepo, user, shelterId)) ||
    (shelterId && shelterCompanyMap?.get(shelterId)) ||
    undefined;
  return withCompanyId(data as Record<string, unknown>, companyId) as T & {
    companyId?: string;
  };
}
