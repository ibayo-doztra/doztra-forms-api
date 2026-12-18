import db from '@adonisjs/lucid/services/db'
import type User from '#models/user'
import UserRole, { type Role } from '#models/user_role'
import AuditService from '#services/audit_service'

export type GrantResult = 'granted' | 'already_granted'
export type RevokeResult = 'revoked' | 'not_granted'

/**
 * Attribution et retrait des rôles du backoffice, toujours tracés dans l'audit
 * (`users.role.grant`, `users.role.revoke`). Un appel sans effet n'est pas tracé.
 */
export default class RoleService {
  static async grant(input: {
    user: Pick<User, 'id' | 'email'>
    role: Role
    grantedBy: Pick<User, 'id' | 'email'> | null
    source: 'cli' | 'backoffice'
  }): Promise<GrantResult> {
    return db.transaction(async (trx) => {
      const existing = await UserRole.query({ client: trx })
        .where('user_id', input.user.id)
        .where('role', input.role)
        .forUpdate()
        .first()
      if (existing) return 'already_granted'

      await UserRole.create(
        { userId: input.user.id, role: input.role, grantedBy: input.grantedBy?.id ?? null },
        { client: trx }
      )
      await AuditService.log(
        {
          actor: input.grantedBy,
          action: 'users.role.grant',
          targetType: 'user',
          targetId: input.user.id,
          metadata: { role: input.role, email: input.user.email, source: input.source },
        },
        trx
      )
      return 'granted'
    })
  }

  static async revoke(input: {
    user: Pick<User, 'id' | 'email'>
    role: Role
    revokedBy: Pick<User, 'id' | 'email'>
  }): Promise<RevokeResult> {
    return db.transaction(async (trx) => {
      const existing = await UserRole.query({ client: trx })
        .where('user_id', input.user.id)
        .where('role', input.role)
        .forUpdate()
        .first()
      if (!existing) return 'not_granted'

      await existing.useTransaction(trx).delete()
      await AuditService.log(
        {
          actor: input.revokedBy,
          action: 'users.role.revoke',
          targetType: 'user',
          targetId: input.user.id,
          metadata: { role: input.role, email: input.user.email, source: 'backoffice' },
        },
        trx
      )
      return 'revoked'
    })
  }
}
