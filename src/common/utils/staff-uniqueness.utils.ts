import { ConflictException } from "@nestjs/common";
import { Repository } from "typeorm";
import { AuthUser } from "../../modules/auth/entities/auth-user.entity";
import { SUB_ADMIN_CUSTOM_ROLE } from "./role.utils";

export const MAX_STAFF_COMPANIES_PER_EMAIL = 5;

export function normalizeStaffEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeStaffPhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function isSubAdminAccount(
  user: Pick<AuthUser, "role" | "customRole">,
): boolean {
  return user.role === "admin" && user.customRole === SUB_ADMIN_CUSTOM_ROLE;
}

export function isSuperAdminAccount(
  user: Pick<AuthUser, "role" | "customRole">,
): boolean {
  return user.role === "admin" && user.customRole !== SUB_ADMIN_CUSTOM_ROLE;
}

export async function findAuthUsersByEmail(
  authUserRepo: Repository<AuthUser>,
  email: string,
): Promise<AuthUser[]> {
  return authUserRepo
    .createQueryBuilder("u")
    .where("LOWER(u.email) = :email", { email: normalizeStaffEmail(email) })
    .getMany();
}

function staffScopeQuery(
  authUserRepo: Repository<AuthUser>,
  parentId: string,
  excludeUserId?: string,
) {
  const qb = authUserRepo
    .createQueryBuilder("u")
    .where(`u.role = 'staff'`)
    .andWhere("u.parentId = :parentId", { parentId })
    .andWhere("u.isDeleted = false");

  if (excludeUserId) {
    qb.andWhere("u.id != :excludeUserId", { excludeUserId });
  }

  return qb;
}

export async function findStaffByEmailAndParent(
  authUserRepo: Repository<AuthUser>,
  parentId: string | undefined,
  email: string,
  excludeUserId?: string,
): Promise<AuthUser | null> {
  if (!parentId) return null;
  return staffScopeQuery(authUserRepo, parentId, excludeUserId)
    .andWhere("LOWER(u.email) = :email", { email: normalizeStaffEmail(email) })
    .getOne();
}

export async function findStaffByPhoneAndParent(
  authUserRepo: Repository<AuthUser>,
  parentId: string | undefined,
  phone: string,
  excludeUserId?: string,
): Promise<AuthUser | null> {
  if (!parentId) return null;
  const normalizedPhone = normalizeStaffPhone(phone);
  if (!normalizedPhone) return null;

  return staffScopeQuery(authUserRepo, parentId, excludeUserId)
    .andWhere("u.mobileNumber IS NOT NULL")
    .andWhere(`REGEXP_REPLACE(u.mobileNumber, '[^0-9]', '', 'g') = :phone`, {
      phone: normalizedPhone,
    })
    .getOne();
}

export async function countStaffCompaniesForEmail(
  authUserRepo: Repository<AuthUser>,
  email: string,
  excludeUserId?: string,
): Promise<number> {
  const qb = authUserRepo
    .createQueryBuilder("u")
    .select("COUNT(DISTINCT u.parentId)", "cnt")
    .where(`u.role = 'staff'`)
    .andWhere("u.isDeleted = false")
    .andWhere("u.parentId IS NOT NULL")
    .andWhere("LOWER(u.email) = :email", { email: normalizeStaffEmail(email) });

  if (excludeUserId) {
    qb.andWhere("u.id != :excludeUserId", { excludeUserId });
  }

  const row = await qb.getRawOne<{ cnt: string }>();
  return parseInt(row?.cnt ?? "0", 10) || 0;
}

/** Sub-admin: one email globally under any admin parent. */
export async function assertSubAdminEmailAvailable(
  authUserRepo: Repository<AuthUser>,
  email: string,
  excludeUserId?: string,
): Promise<void> {
  const normalizedEmail = normalizeStaffEmail(email);
  const qb = authUserRepo
    .createQueryBuilder("u")
    .where(`u.role = 'admin'`)
    .andWhere("u.customRole = :subAdmin", { subAdmin: SUB_ADMIN_CUSTOM_ROLE })
    .andWhere("u.isDeleted = false")
    .andWhere("LOWER(u.email) = :email", { email: normalizedEmail });

  if (excludeUserId) {
    qb.andWhere("u.id != :excludeUserId", { excludeUserId });
  }

  const existing = await qb.getOne();
  if (existing) {
    throw new ConflictException(
      `A team member with email ${normalizedEmail} already exists under an admin account.`,
    );
  }
}

export async function assertStaffEmailUniqueForCompany(
  authUserRepo: Repository<AuthUser>,
  parentId: string | undefined,
  email: string,
  excludeUserId?: string,
): Promise<void> {
  if (!parentId) return;

  const normalizedEmail = normalizeStaffEmail(email);
  const dup = await findStaffByEmailAndParent(
    authUserRepo,
    parentId,
    normalizedEmail,
    excludeUserId,
  );
  if (dup) {
    const msg = dup.isInvited
      ? `A pending invitation has already been sent to ${normalizedEmail} for this company.`
      : `An employee with email ${normalizedEmail} already exists for this company.`;
    throw new ConflictException(msg);
  }
}

export async function assertStaffPhoneUniqueForCompany(
  authUserRepo: Repository<AuthUser>,
  parentId: string | undefined,
  phone: string,
  excludeUserId?: string,
): Promise<void> {
  if (!parentId) return;

  const dup = await findStaffByPhoneAndParent(
    authUserRepo,
    parentId,
    phone,
    excludeUserId,
  );
  if (dup) {
    const msg = dup.isInvited
      ? `An invited employee with this phone number already exists for this company.`
      : `An employee with phone ${phone} already exists for this company.`;
    throw new ConflictException(msg);
  }
}

/**
 * Staff under a company: unique per parent_id, max 5 different companies per email.
 * Same email may also exist as a sub-admin under an admin (separate account).
 */
export async function assertEmployeeEmailAvailable(
  authUserRepo: Repository<AuthUser>,
  parentId: string | undefined,
  email: string,
  excludeUserId?: string,
): Promise<void> {
  const normalizedEmail = normalizeStaffEmail(email);
  await assertStaffEmailUniqueForCompany(
    authUserRepo,
    parentId,
    normalizedEmail,
    excludeUserId,
  );

  const alreadyThisCompany = parentId
    ? await findStaffByEmailAndParent(
        authUserRepo,
        parentId,
        normalizedEmail,
        excludeUserId,
      )
    : null;
  if (alreadyThisCompany) return;

  const companyCount = await countStaffCompaniesForEmail(
    authUserRepo,
    normalizedEmail,
    excludeUserId,
  );
  if (companyCount >= MAX_STAFF_COMPANIES_PER_EMAIL) {
    throw new ConflictException(
      `Email ${normalizedEmail} is already registered as staff under the maximum of ${MAX_STAFF_COMPANIES_PER_EMAIL} companies.`,
    );
  }
}

/** Company / shelter / admin signup — blocked if a non-staff account already uses the email. */
export async function assertCompanySignupEmailAvailable(
  authUserRepo: Repository<AuthUser>,
  email: string,
): Promise<void> {
  const normalizedEmail = normalizeStaffEmail(email);
  const users = await findAuthUsersByEmail(authUserRepo, normalizedEmail);
  const conflict = users.find(
    (u) =>
      u.role === "company" ||
      u.role === "shelter" ||
      u.role === "admin" ||
      u.role === "team_member",
  );
  if (conflict) {
    throw new ConflictException(
      `An account with email "${normalizedEmail}" already exists.`,
    );
  }
}
