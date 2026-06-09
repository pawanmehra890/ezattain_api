/**
 * Returns true for roles that should have admin-level (unrestricted) data access.
 * team_member is created by admin and should see all data the same way admin does.
 * Sub-admins (role=admin, customRole=sub_admin) also receive admin-level API scope.
 */
export const SUB_ADMIN_CUSTOM_ROLE = "sub_admin";

export function isSubAdmin(user?: {
  role?: string;
  customRole?: string;
}): boolean {
  return user?.role === "admin" && user?.customRole === SUB_ADMIN_CUSTOM_ROLE;
}

/** Primary platform admin — not a sub-admin team member. */
export function isSuperAdmin(user?: {
  role?: string;
  customRole?: string;
}): boolean {
  return user?.role === "admin" && user?.customRole !== SUB_ADMIN_CUSTOM_ROLE;
}

export function isAdminRole(
  role: string | undefined,
  customRole?: string,
): boolean {
  if (role === "admin" && customRole === SUB_ADMIN_CUSTOM_ROLE) return true;
  return role === "admin" || role === "team_member";
}

/** Legacy team_member or new sub-admin accounts. */
export function isTeamMemberAccount(user?: {
  role?: string;
  customRole?: string;
}): boolean {
  return user?.role === "team_member" || isSubAdmin(user);
}
