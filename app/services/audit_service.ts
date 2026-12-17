import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import AuditLog from '#models/audit_log'
import type User from '#models/user'
import type { JsonObject } from '#types/json'
import { appEnv } from '#config/app'

export interface AuditEntry {
  /** Nul pour une action faite hors session (commande ace). */
  actor: Pick<User, 'id' | 'email'> | null
  action: string
  targetType?: string
  targetId?: string
  metadata?: JsonObject
}

/**
 * Seul point d'écriture du journal d'audit. À appeler dans la transaction de l'écriture
 * auditée : l'une ne va jamais sans l'autre.
 */
export default class AuditService {
  static async log(entry: AuditEntry, trx?: TransactionClientContract): Promise<AuditLog> {
    return AuditLog.create(
      {
        actorId: entry.actor?.id ?? null,
        actorEmail: entry.actor?.email ?? null,
        action: entry.action,
        targetType: entry.targetType ?? null,
        targetId: entry.targetId ?? null,
        metadata: entry.metadata ?? {},
        env: appEnv,
      },
      { client: trx }
    )
  }
}
