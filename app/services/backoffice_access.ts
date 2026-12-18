import type User from '#models/user'
import UserRole from '#models/user_role'
import BackofficePermission, {
  PERMISSION_KEYS,
  permissionKey,
  type BackofficeLevel,
  type BackofficeSection,
  type PermissionKey,
} from '#models/backoffice_permission'

/**
 * Droits d'un compte sur le backoffice (PRD F-B1). Calculés à chaque requête, jamais mis en
 * cache : un rôle ou une permission retirés s'appliquent immédiatement.
 */
export type BackofficeAccessContext = {
  isSuperadmin: boolean
  isBackoffice: boolean
  /**
   * Permissions **effectives** : toutes vraies pour un super-admin.
   */
  permissions: Record<PermissionKey, boolean>
}

/**
 * Source unique des règles d'accès au backoffice (règle 15 du CLAUDE.md) : le middleware
 * `backoffice` et la route de contexte s'y réfèrent.
 */
export default class BackofficeAccess {
  static async for(user: Pick<User, 'id'>): Promise<BackofficeAccessContext> {
    const [roles, stored] = await Promise.all([
      UserRole.query().where('user_id', user.id).select('role'),
      BackofficePermission.find(user.id),
    ])
    const isSuperadmin = roles.some(({ role }) => role === 'superadmin')
    const isBackoffice = isSuperadmin || roles.some(({ role }) => role === 'backoffice')

    const permissions = Object.fromEntries(
      PERMISSION_KEYS.map((key) => [key, isSuperadmin || (isBackoffice && stored?.[key] === true)])
    ) as Record<PermissionKey, boolean>

    return { isSuperadmin, isBackoffice, permissions }
  }

  /**
   * Un super-admin passe partout ; un compte `backoffice` selon ses permissions ; les autres
   * jamais.
   */
  static can(
    access: BackofficeAccessContext,
    section: BackofficeSection,
    level: BackofficeLevel
  ): boolean {
    return access.isBackoffice && access.permissions[permissionKey(section, level)]
  }
}
