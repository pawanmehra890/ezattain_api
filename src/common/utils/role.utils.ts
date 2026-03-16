/**
 * Returns true for roles that should have admin-level (unrestricted) data access.
 * team_member is created by admin and should see all data the same way admin does.
 */
export function isAdminRole(role: string | undefined): boolean {
  return role === 'admin' || role === 'team_member';
}
