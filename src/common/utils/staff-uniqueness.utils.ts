import { ConflictException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { AuthUser } from '../../modules/auth/entities/auth-user.entity';

export function normalizeStaffEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeStaffPhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

function staffScopeQuery(
  authUserRepo: Repository<AuthUser>,
  parentId: string,
  excludeUserId?: string,
) {
  const qb = authUserRepo.createQueryBuilder('u')
    .where(`u.role = 'staff'`)
    .andWhere('u.parentId = :parentId', { parentId })
    .andWhere('u.isDeleted = false');

  if (excludeUserId) {
    qb.andWhere('u.id != :excludeUserId', { excludeUserId });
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
    .andWhere('LOWER(u.email) = :email', { email: normalizeStaffEmail(email) })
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
    .andWhere('u.mobileNumber IS NOT NULL')
    .andWhere(`REGEXP_REPLACE(u.mobileNumber, '[^0-9]', '', 'g') = :phone`, { phone: normalizedPhone })
    .getOne();
}

export async function assertStaffEmailUniqueForCompany(
  authUserRepo: Repository<AuthUser>,
  parentId: string | undefined,
  email: string,
  excludeUserId?: string,
): Promise<void> {
  if (!parentId) return;

  const normalizedEmail = normalizeStaffEmail(email);
  const dup = await findStaffByEmailAndParent(authUserRepo, parentId, normalizedEmail, excludeUserId);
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

  const dup = await findStaffByPhoneAndParent(authUserRepo, parentId, phone, excludeUserId);
  if (dup) {
    const msg = dup.isInvited
      ? `An invited employee with this phone number already exists for this company.`
      : `An employee with phone ${phone} already exists for this company.`;
    throw new ConflictException(msg);
  }
}

/** Ensures email is available for a new/updated employee under this company. */
export async function assertEmployeeEmailAvailable(
  authUserRepo: Repository<AuthUser>,
  parentId: string | undefined,
  email: string,
  excludeUserId?: string,
): Promise<void> {
  const normalizedEmail = normalizeStaffEmail(email);
  await assertStaffEmailUniqueForCompany(authUserRepo, parentId, normalizedEmail, excludeUserId);

  const qb = authUserRepo.createQueryBuilder('u')
    .where('LOWER(u.email) = :email', { email: normalizedEmail });
  if (excludeUserId) qb.andWhere('u.id != :excludeUserId', { excludeUserId });

  const existing = await qb.getOne();
  if (existing) {
    throw new ConflictException(`User with email ${normalizedEmail} already exists.`);
  }
}
