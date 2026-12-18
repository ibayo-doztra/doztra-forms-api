import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import AuditLog from '#models/audit_log'
import type User from '#models/user'
import type { JsonObject } from '#types/json'
import { appEnv } from '#config/app'

/**
 * Actions tracées (PRD F-B5). Liste fermée : elle sert aussi au filtre du journal (E5-05).
 * Les lignes reprises de l'ancien système gardent leur action d'origine.
 */
export const AUDIT_ACTIONS = [
  'users.role.grant',
  'users.role.revoke',
  'users.permissions.update',
  'users.delete',
  'forms.status',
  'forms.delete',
  'responses.delete',
] as const
export type AuditAction = (typeof AUDIT_ACTIONS)[number]

export const AUDIT_TARGET_TYPES = ['user', 'form', 'response'] as const
export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number]

export interface AuditEntry {
  /** Nul pour une action faite hors session (commande ace). */
  actor: Pick<User, 'id' | 'email'> | null
  action: AuditAction
  targetType: AuditTargetType
  targetId: string
  metadata?: JsonObject
}

/**
 * Seul point d'écriture du journal d'audit (règle 8 du CLAUDE.md). La transaction est
 * obligatoire : la ligne d'audit est écrite avec l'écriture qu'elle trace, et disparaît avec
 * elle si la transaction est annulée.
 *
 * L'email de l'acteur est recopié : la ligne reste lisible après la suppression de son compte.
 */
export default class AuditService {
  static async log(entry: AuditEntry, trx: TransactionClientContract): Promise<AuditLog> {
    return AuditLog.create(
      {
        actorId: entry.actor?.id ?? null,
        actorEmail: entry.actor?.email ?? null,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        metadata: entry.metadata ?? {},
        env: appEnv,
      },
      { client: trx }
    )
  }

  /**
   * Journal pour le backoffice (PRD F-B5) : les lignes les plus récentes d'abord.
   */
  static recent(filters: { action?: AuditAction; limit: number }): Promise<AuditLog[]> {
    const query = AuditLog.query().orderBy('created_at', 'desc').orderBy('id', 'asc')
    if (filters.action) query.where('action', filters.action)
    return query.limit(filters.limit)
  }
}
