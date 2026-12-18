import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import BackofficePermission, {
  PERMISSION_KEYS,
  type PermissionKey,
} from '#models/backoffice_permission'
import type { Role } from '#models/user_role'
import BusinessException from '#exceptions/business_exception'
import { ERROR_MESSAGES } from '#exceptions/messages'
import AuditService from '#services/audit_service'
import BrandingService from '#services/branding_service'
import RoleService from '#services/role_service'
import type { BackofficeAccessContext } from '#services/backoffice_access'
import { containsPattern } from '#helpers/sql'
import type { PageParams } from '#helpers/pagination'

type Actor = Pick<User, 'id' | 'email'>

/**
 * Gestion des comptes depuis le backoffice (PRD F-B2). La permission de la route est vérifiée
 * par le middleware ; ce service ajoute les règles propres aux comptes :
 * - aucune écriture sur son propre compte (pas d'auto-promotion, pas d'auto-suppression) ;
 * - un compte super-admin, ou le rôle `superadmin`, ne se gère que par un super-admin.
 */
export default class BackofficeUserService {
  static async paginate({ page, perPage }: PageParams, search?: string) {
    const query = User.query()
      .preload('roles')
      .preload('backofficePermission')
      .orderBy('created_at', 'desc')
      .orderBy('id', 'asc')

    if (search) {
      const pattern = containsPattern(search)
      query.where((sub) => sub.whereILike('email', pattern).orWhereILike('full_name', pattern))
    }
    return query.paginate(page, perPage)
  }

  static async grantRole(actor: Actor, access: BackofficeAccessContext, id: string, role: Role) {
    const target = await this.manageable(actor, access, id, role)
    await RoleService.grant({ user: target, role, grantedBy: actor, source: 'backoffice' })
    return this.load(id)
  }

  static async revokeRole(actor: Actor, access: BackofficeAccessContext, id: string, role: Role) {
    const target = await this.manageable(actor, access, id, role)
    await RoleService.revoke({ user: target, role, revokedBy: actor })
    return this.load(id)
  }

  static async updatePermissions(
    actor: Actor,
    access: BackofficeAccessContext,
    id: string,
    permissions: Record<PermissionKey, boolean>
  ) {
    const target = await this.manageable(actor, access, id)

    await db.transaction(async (trx) => {
      const stored = await BackofficePermission.query({ client: trx })
        .where('user_id', target.id)
        .forUpdate()
        .first()
      const before = stored ? pickPermissions(stored) : null

      const row = stored ?? new BackofficePermission().fill({ userId: target.id })
      row.useTransaction(trx).merge({ ...permissions, updatedBy: actor.id })
      await row.save()

      await AuditService.log(
        {
          actor,
          action: 'users.permissions.update',
          targetType: 'user',
          targetId: target.id,
          metadata: { email: target.email, before, after: permissions },
        },
        trx
      )
    })
    return this.load(id)
  }

  /**
   * Suppression d'un compte : ses formulaires, réponses, rôles, permissions et sessions
   * disparaissent en cascade ; les lignes d'audit restent (acteur mis à nul). Ses fichiers sont
   * supprimés ensuite.
   */
  static async delete(actor: Actor, access: BackofficeAccessContext, id: string) {
    if (id === actor.id) {
      throw new BusinessException(ERROR_MESSAGES.backofficeSelfDelete, 403)
    }
    const target = await this.manageable(actor, access, id)

    await db.transaction(async (trx) => {
      const locked = await User.query({ client: trx })
        .where('id', target.id)
        .forUpdate()
        .firstOrFail()
      await AuditService.log(
        {
          actor,
          action: 'users.delete',
          targetType: 'user',
          targetId: locked.id,
          metadata: { email: locked.email },
        },
        trx
      )
      await locked.useTransaction(trx).delete()
    })
    await BrandingService.deleteOwnerFiles(target.id)
  }

  static async load(id: string): Promise<User> {
    return User.query()
      .where('id', id)
      .preload('roles')
      .preload('backofficePermission')
      .firstOrFail()
  }

  /**
   * Le compte visé, s'il peut être modifié par cet acteur. 404 s'il n'existe pas.
   */
  private static async manageable(
    actor: Actor,
    access: BackofficeAccessContext,
    id: string,
    role?: Role
  ): Promise<User> {
    const target = await this.load(id)
    if (target.id === actor.id) {
      throw new BusinessException(ERROR_MESSAGES.backofficeSelf, 403)
    }
    const touchesSuperadmin =
      role === 'superadmin' || target.roles.some((granted) => granted.role === 'superadmin')
    if (touchesSuperadmin && !access.isSuperadmin) {
      throw new BusinessException(ERROR_MESSAGES.backofficeSuperadminOnly, 403)
    }
    return target
  }
}

function pickPermissions(row: BackofficePermission): Record<PermissionKey, boolean> {
  return Object.fromEntries(PERMISSION_KEYS.map((key) => [key, row[key] === true])) as Record<
    PermissionKey,
    boolean
  >
}
