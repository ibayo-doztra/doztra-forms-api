import UserRole, { type Role } from '#models/user_role'
import BackofficePermission, { type PermissionKey } from '#models/backoffice_permission'
import type User from '#models/user'

/**
 * Donne un rôle et, au besoin, des permissions à un compte de test.
 */
export async function grantBackoffice(
  user: User,
  role: Role | null,
  permissions: Partial<Record<PermissionKey, boolean>> = {}
) {
  if (role) await UserRole.create({ userId: user.id, role })
  if (Object.keys(permissions).length) {
    await BackofficePermission.create({ userId: user.id, ...permissions })
  }
  return user
}
